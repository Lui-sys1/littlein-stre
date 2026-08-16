import "dotenv/config";
import cors from "cors";
import express from "express";
import productsRouter from "./routes/products.js";
import paymentsRouter from "./routes/payments.js";
import { firebaseIsConfigured } from "./services/firebase.js";

const app = express();
app.use(cors({ origin: process.env.CLIENT_ORIGIN?.split(",") || true }));
app.use(express.json({ limit: "1mb" }));

app.get("/health", (_req, res) => res.json({ ok: true, firebaseConfigured: firebaseIsConfigured() }));
app.use("/api/products", productsRouter);
app.use("/api/payment-methods", paymentsRouter);
app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(error.message === "Invalid product data." || error.message === "Invalid old price." ? 400 : 500)
    .json({ error: error.message || "Unexpected server error." });
});

app.listen(process.env.PORT || 3000, () => console.log("Littlefin Stream API started."));
