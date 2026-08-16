function productCards() {
  return [...document.querySelectorAll(".card")].map((card) => {
    const onclick = card.querySelector("button[onclick]")?.getAttribute("onclick") || "";
    const match = onclick.match(/agregarCarrito\('([^']+)'/);
    return { card, cartName: match?.[1] };
  }).filter((item) => item.cartName);
}

function targetGrid(category) {
  return [...document.querySelectorAll("section.section")].find((section) => section.querySelector("h2")?.textContent.includes(category))?.querySelector(".grid");
}

function appendProduct(product) {
  const grid = targetGrid(product.category);
  if (!grid) return;
  const card = document.createElement("div"); card.className = "card";
  const image = product.image ? `<img src="${product.image}" class="logo" loading="lazy" alt="${product.name}">` : "";
  card.innerHTML = `${image}<h3></h3><p class="price"></p><p class="instantaneo"></p><button>Agregar al carrito</button>`;
  card.querySelector("h3").textContent = product.name;
  card.querySelector(".price").textContent = `$${Number(product.price).toFixed(0)}`;
  card.querySelector(".instantaneo").textContent = product.description || "";
  card.querySelector("button").addEventListener("click", () => agregarCarrito(product.cartName || product.name, Number(product.price)));
  grid.appendChild(card);
}

async function syncStorefront() {
  const baseUrl = window.LITTLEFIN_API_URL?.replace(/\/$/, "");
  if (!baseUrl) return;
  try {
    const response = await fetch(`${baseUrl}/api/products?active=true`);
    if (!response.ok) throw new Error("Catalog API unavailable");
    const existing = new Map(productCards().map((item) => [item.cartName, item.card]));
    for (const product of await response.json()) {
      const card = existing.get(product.cartName || product.name);
      if (!card) { appendProduct(product); continue; }
      card.querySelector(".price").textContent = `$${Number(product.price).toFixed(0)}`;
      const button = card.querySelector("button");
      button.setAttribute("onclick", `agregarCarrito('${(product.cartName || product.name).replace(/'/g, "\\'")}',${Number(product.price)})`);
    }
  } catch (error) { console.warn("Littlefin storefront is using its verified static catalog.", error); }
}
syncStorefront();
