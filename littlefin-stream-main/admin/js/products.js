import { api, protectPage } from "./app.js";
protectPage();
const form = document.querySelector("#product-form");
const editor = document.querySelector("#editor");
const message = document.querySelector("#message");
let products = [];
const field = (name) => form.elements[name];

function showEditor(product = null) {
  form.reset(); field("id").value = product?.id || "";
  for (const name of ["name", "cartName", "price", "oldPrice", "description", "category", "image", "active", "type", "savings"]) if (product && product[name] != null) field(name).value = product[name];
  field("comboItems").value = product?.comboItems?.join(", ") || "";
  document.querySelector("#form-title").textContent = product ? "Editar producto" : "Agregar producto";
  editor.hidden = false; editor.scrollIntoView({ behavior: "smooth" });
}
function escape(value) { const node = document.createElement("span"); node.textContent = value || ""; return node.innerHTML; }
function render() { document.querySelector("#products").innerHTML = products.map((p) => `<tr><td>${p.image ? `<img class="thumb" src="../${escape(p.image)}" alt="">` : "—"}</td><td>${escape(p.name)}</td><td>$${p.price}</td><td>${escape(p.category)}</td><td>${p.active ? "Activo" : "Inactivo"}</td><td>${escape(p.type)}</td><td><button data-edit="${p.id}">Editar</button></td></tr>`).join(""); }
async function load() { products = await api("/api/products"); render(); }
document.querySelector("#new-product").addEventListener("click", () => showEditor());
document.querySelector("#cancel").addEventListener("click", () => { editor.hidden = true; });
document.querySelector("#products").addEventListener("click", (event) => { const id = event.target.dataset.edit; if (id) showEditor(products.find((p) => p.id === id)); });
form.addEventListener("submit", async (event) => { event.preventDefault(); message.textContent = ""; const data = Object.fromEntries(new FormData(form)); data.active = data.active === "true"; data.comboItems = data.comboItems ? data.comboItems.split(",").map((value) => value.trim()).filter(Boolean) : []; try { if (data.id) await api(`/api/products/${data.id}`, { method: "PATCH", body: JSON.stringify(data) }); else await api("/api/products", { method: "POST", body: JSON.stringify(data) }); editor.hidden = true; await load(); } catch (error) { message.textContent = error.message; } });
load().catch((error) => { message.textContent = error.message; });
