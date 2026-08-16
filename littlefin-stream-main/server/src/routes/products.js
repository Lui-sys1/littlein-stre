import { Router } from "express";
import multer from "multer";
import { requireAdmin } from "../middleware/auth.js";
import { getFirebase } from "../services/firebase.js";

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const allowedTypes = new Set(["producto", "combo", "videojuego"]);
const allowedCategories = new Set(["Más vendidos", "Recomendado", "Económico", "Combos", "Videojuegos"]);

function sanitizeProduct(input) {
  const product = {
    name: String(input.name || "").trim(),
    cartName: String(input.cartName || input.name || "").trim(),
    price: Number(input.price),
    oldPrice: input.oldPrice === "" || input.oldPrice == null ? null : Number(input.oldPrice),
    description: String(input.description || "").trim(),
    category: String(input.category || "").trim(),
    image: String(input.image || "").trim(),
    active: input.active === true || input.active === "true",
    type: String(input.type || "").trim(),
    savings: input.savings === "" || input.savings == null ? null : Number(input.savings),
    comboItems: Array.isArray(input.comboItems) ? input.comboItems : []
  };
  if (!product.name || !Number.isFinite(product.price) || !allowedTypes.has(product.type) || !allowedCategories.has(product.category)) {
    throw new Error("Invalid product data.");
  }
  if (product.oldPrice !== null && !Number.isFinite(product.oldPrice)) throw new Error("Invalid old price.");
  return product;
}

router.get("/", async (req, res, next) => {
  try {
    const { db } = getFirebase();
    let query = db.collection("products").orderBy("createdAt", "asc");
    if (req.query.active === "true") query = query.where("active", "==", true);
    const snapshot = await query.get();
    res.json(snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })));
  } catch (error) { next(error); }
});

router.post("/", requireAdmin, async (req, res, next) => {
  try {
    const { db, admin } = getFirebase();
    const product = sanitizeProduct(req.body);
    const doc = await db.collection("products").add({ ...product, createdAt: admin.firestore.FieldValue.serverTimestamp(), updatedAt: admin.firestore.FieldValue.serverTimestamp() });
    res.status(201).json({ id: doc.id });
  } catch (error) { next(error); }
});

router.patch("/:id", requireAdmin, async (req, res, next) => {
  try {
    const { db, admin } = getFirebase();
    const product = sanitizeProduct(req.body);
    const existing = await db.collection("products").doc(req.params.id).get();
    if (!existing.exists) return res.status(404).json({ error: "Product not found." });
    // Existing cart identifiers are immutable: price/content edits never break saved carts.
    product.cartName = existing.data().cartName;
    await db.collection("products").doc(req.params.id).update({ ...product, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
    res.sendStatus(204);
  } catch (error) { next(error); }
});

router.post("/upload", requireAdmin, upload.single("image"), async (req, res, next) => {
  try {
    if (!req.file?.mimetype.startsWith("image/")) return res.status(400).json({ error: "An image file is required." });
    const { bucket } = getFirebase();
    const path = `products/${Date.now()}-${req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, "-")}`;
    const file = bucket.file(path);
    await file.save(req.file.buffer, { contentType: req.file.mimetype, resumable: false });
    await file.makePublic();
    res.status(201).json({ image: `https://storage.googleapis.com/${bucket.name}/${path}` });
  } catch (error) { next(error); }
});

export default router;
