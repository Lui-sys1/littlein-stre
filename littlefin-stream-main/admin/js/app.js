import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";

const config = window.LITTLEFIN_FIREBASE_CONFIG;
export const configured = Boolean(config?.apiKey && window.LITTLEFIN_API_URL);
const app = configured ? initializeApp(config) : null;
export const auth = app ? getAuth(app) : null;

export async function api(path, options = {}) {
  if (!configured) throw new Error("Configura Firebase Web y LITTLEFIN_API_URL antes de usar el panel.");
  const token = await auth.currentUser?.getIdToken();
  const isFormData = options.body instanceof FormData;
  const response = await fetch(`${window.LITTLEFIN_API_URL.replace(/\/$/, "")}${path}`, {
    headers: { ...(isFormData ? {} : { "Content-Type": "application/json" }), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers },
    ...options
  });
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "No se pudo completar la operación.");
  return response.status === 204 ? null : response.json();
}

export function protectPage() {
  if (!auth) { document.body.dataset.configured = "false"; return; }
  onAuthStateChanged(auth, (user) => { if (!user) window.location.replace("login.html"); });
}

window.addEventListener("DOMContentLoaded", () => {
  document.querySelector("[data-signout]")?.addEventListener("click", async () => { await signOut(auth); window.location.replace("login.html"); });
  const form = document.querySelector("#login-form");
  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = document.querySelector("#login-message");
    try {
      if (!auth) throw new Error("Configura Firebase Web y la URL de la API.");
      await signInWithEmailAndPassword(auth, form.email.value, form.password.value);
      window.location.replace("index.html");
    } catch (error) { message.textContent = error.message; }
  });
});
