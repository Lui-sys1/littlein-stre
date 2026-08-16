import admin from "firebase-admin";

const required = ["FIREBASE_PROJECT_ID", "FIREBASE_CLIENT_EMAIL", "FIREBASE_PRIVATE_KEY"];

export function firebaseIsConfigured() {
  return required.every((name) => Boolean(process.env[name]));
}

export function getFirebase() {
  if (!firebaseIsConfigured()) {
    throw new Error("Firebase Admin is not configured. Set the Firebase variables in Render.");
  }

  if (!admin.apps.length) {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n")
      }),
      storageBucket: process.env.FIREBASE_STORAGE_BUCKET || undefined
    });
  }

  return { admin, db: admin.firestore(), bucket: admin.storage().bucket() };
}
