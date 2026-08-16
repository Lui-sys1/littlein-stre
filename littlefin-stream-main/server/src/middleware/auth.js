import { getFirebase } from "../services/firebase.js";

export async function requireAdmin(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ error: "Authentication required." });

  try {
    const { admin } = getFirebase();
    const decoded = await admin.auth().verifyIdToken(token);
    if (decoded.admin !== true) return res.status(403).json({ error: "Administrator permission required." });
    req.user = decoded;
    next();
  } catch (error) {
    res.status(401).json({ error: "Invalid or expired administrator session." });
  }
}
