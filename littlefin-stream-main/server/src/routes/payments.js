import { Router } from "express";
import { requireAdmin } from "../middleware/auth.js";
import { getFirebase } from "../services/firebase.js";

const router = Router();
const allowedIds = new Set(["transferencia", "link", "efectivo"]);

router.get("/", async (req, res, next) => {
  try {
    const { db } = getFirebase();
    let query = db.collection("paymentMethods").orderBy("order", "asc");
    if (req.query.active === "true") query = query.where("active", "==", true);
    const snapshot = await query.get();
    res.json(snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })));
  } catch (error) { next(error); }
});

router.put("/:id", requireAdmin, async (req, res, next) => {
  try {
    if (!allowedIds.has(req.params.id)) return res.status(400).json({ error: "Unknown payment method." });
    const { db, admin } = getFirebase();
    const method = {
      name: String(req.body.name || "").trim(), description: String(req.body.description || "").trim(),
      instructions: String(req.body.instructions || "").trim(), paymentUrl: String(req.body.paymentUrl || "").trim(),
      bank: String(req.body.bank || "").trim(), accountHolder: String(req.body.accountHolder || "").trim(),
      accountNumber: String(req.body.accountNumber || "").trim(), clabe: String(req.body.clabe || "").trim(),
      additionalInfo: String(req.body.additionalInfo || "").trim(), active: Boolean(req.body.active), order: Number(req.body.order)
    };
    if (!method.name || !Number.isFinite(method.order)) return res.status(400).json({ error: "Invalid payment method." });
    await db.collection("paymentMethods").doc(req.params.id).set({ ...method, updatedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
    res.sendStatus(204);
  } catch (error) { next(error); }
});

export default router;
