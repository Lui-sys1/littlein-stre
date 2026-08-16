// Canonical migration snapshot. cartName preserves the existing carrito identifier.
const stream = "assets/images/streaming/";
const game = "assets/images/videojuegos/";
const product = (id, name, price, category, image, description = "", extra = {}) => ({ id, name, cartName: name, price, oldPrice: null, description, category, image, active: true, type: "producto", ...extra });
const combo = (id, name, price, oldPrice, savings, description, comboItems, image = "") => ({ id, name, cartName: name, price, oldPrice, savings, description, comboItems, category: "Combos", image, active: true, type: "combo" });

export const catalog = [
  product("netflix-1-mes", "Netflix 1 Mes", 110, "Más vendidos", `${stream}netflix.png`, "Entrega inmediata"),
  product("vix-pase-mundial", "Vix pase al mundial", 200, "Más vendidos", `${stream}pase.jpg`, "Entrega inmediata"),
  product("disney-1-mes", "Disney+ 1 Mes", 70, "Más vendidos", `${stream}disney.jpg`, "Entrega inmediata"),
  product("prime-video", "Prime Video", 40, "Más vendidos", `${stream}prime.jpeg`, "Entrega inmediata"),
  product("youtube-premium", "YouTube Premium", 65, "Recomendado", `${stream}youTube.png`, "Entrega inmediata"),
  product("fox-one", "Fox One", 65, "Recomendado", `${stream}fox.png`, "Entrega inmediata"),
  product("hbo-estandar", "HBO Estándar", 45, "Recomendado", `${stream}max.jpeg`, "Entrega inmediata"),
  product("apple-tv", "Apple TV", 45, "Recomendado", `${stream}apple.png`, "Entrega inmediata"),
  product("vix-1-mes", "VIX 1 Mes", 35, "Económico", `${stream}vix.jpg`, "Entrega inmediata"),
  product("crunchyroll", "Crunchyroll", 45, "Económico", `${stream}crunchyroll.jpeg`, "Entrega inmediata"),
  product("paramount-plus", "Paramount+", 40, "Económico", `${stream}paramount.jpeg`, "Entrega inmediata"),
  product("vix-2-meses", "VIX 2 Meses", 60, "Económico", `${stream}vix.jpg`, "Entrega inmediata"),
  combo("combo-streaming-pro", "Combo Streaming PRO", 199, 220, 21, "Netflix + Disney + Prime", ["Netflix", "Disney+", "Prime Video"]),
  combo("combo-entretenimiento", "Combo Entretenimiento", 139, 175, 36, "YouTube + HBO + Viki", ["YouTube", "HBO", "Viki"]),
  combo("combo-sport", "Combo Sport", 240, 265, 25, "Fox One + Vix Pase Mundial", ["Fox One", "Vix Pase Mundial"]),
  combo("combo-arcoiris", "Combo Arcoiris", 110, 150, 40, "Netflix + Prime Video", ["Netflix", "Prime Video"]),
  combo("combo-chico", "Combo Chico", 110, 135, 25, "Disney+ + HBO Max Premium", ["Disney+", "HBO Max Premium"]),
  combo("combo-nino", "Combo Niño", 125, 155, 30, "Disney+ + VIX 1 mes + Paramount+", ["Disney+", "VIX 1 mes", "Paramount+"]),
  combo("combo-campana", "Combo Campana", 165, 180, 15, "Disney+ + Netflix", ["Disney+", "Netflix"]),
  combo("combo-basico", "Combo Básico", 69, 80, 11, "VIX + Crunchyroll", ["VIX", "Crunchyroll"]),
  product("free-fire-100", "Free Fire • 100 diamantes + 10 bonus 🔥", 49, "Videojuegos", `${game}free.png`, "Entrega inmediata", { cartName: "Free Fire - 100 diamantes + 10 bonus", type: "videojuego" }),
  product("free-fire-310", "Free Fire • 310 diamantes + 31 bonus 🔥", 89, "Videojuegos", `${game}free.png`, "Entrega inmediata", { cartName: "Free Fire - 310 diamantes + 31 bonus", type: "videojuego" }),
  product("free-fire-520", "Free Fire • 520 diamantes + 52 bonus 🔥", 129, "Videojuegos", `${game}free.png`, "Entrega inmediata", { cartName: "Free Fire - 520 diamantes + 52 bonus", type: "videojuego" }),
  product("free-fire-1060", "Free Fire • 1060 diamantes + 106 bonus 🔥", 229, "Videojuegos", `${game}free.png`, "Entrega inmediata", { cartName: "Free Fire - 1060 diamantes + 106 bonus", type: "videojuego" }),
  product("free-fire-2180", "Free Fire • 2180 diamantes + 218 bonus 🔥", 409, "Videojuegos", `${game}free.png`, "Entrega inmediata", { cartName: "Free Fire - 2180 diamantes + 218 bonus", type: "videojuego" }),
  product("free-fire-5600", "Free Fire • 5600 diamantes + 560 bonus 🔥", 979, "Videojuegos", `${game}free.png`, "Entrega inmediata", { cartName: "Free Fire - 5600 diamantes + 560 bonus", type: "videojuego" }),
  product("roblox-260", "Roblox • Tarjeta $260 🔥", 260, "Videojuegos", `${game}roblox.png`, "Entrega inmediata", { cartName: "Roblox - Tarjeta $260", type: "videojuego" }),
  product("roblox-340", "Roblox • Tarjeta $340 🔥", 340, "Videojuegos", `${game}roblox.png`, "Entrega inmediata", { cartName: "Roblox - Tarjeta $340", type: "videojuego" }),
  product("playstation-220", "PlayStation • Tarjeta $220 🔥", 220, "Videojuegos", `${game}station.jpeg`, "Entrega inmediata", { cartName: "PlayStation - Tarjeta $220", type: "videojuego" }),
  product("playstation-520", "PlayStation • Tarjeta $520 🔥", 520, "Videojuegos", `${game}station.jpeg`, "Entrega inmediata", { cartName: "PlayStation - Tarjeta $520", type: "videojuego" }),
  product("xbox-game-pass", "Xbox Game Pass Ultimate - 1 Mes 🔥", 530, "Videojuegos", `${game}xbox.jpeg`, "Entrega inmediata", { cartName: "Xbox - Game Pass", type: "videojuego" }),
  product("xbox-260", "Xbox Game Pass Essencial • 1 Mes 🔥", 260, "Videojuegos", `${game}xbox.jpeg`, "Entrega inmediata", { cartName: "Xbox - Tarjeta $260", type: "videojuego" }),
  product("google-play-140", "Google Play • Tarjeta $140 🔥", 140, "Videojuegos", `${game}play.png`, "Entrega inmediata", { cartName: "Google Play - Tarjeta $140", type: "videojuego" }),
  product("google-play-360", "Google Play • Tarjeta $360 🔥", 360, "Videojuegos", `${game}play.png`, "Entrega inmediata", { cartName: "Google Play - Tarjeta $360", type: "videojuego" })
];

export const paymentMethods = [
  { id: "transferencia", name: "Transferencia bancaria", description: "Pago directo a cuenta bancaria", instructions: "", bank: "", accountHolder: "", accountNumber: "", clabe: "", additionalInfo: "", paymentUrl: "", active: true, order: 1 },
  { id: "link", name: "Link de pago", description: "Paga con tarjeta o transferencia", instructions: "", paymentUrl: "", active: true, order: 2 },
  { id: "efectivo", name: "Efectivo", description: "Pago en efectivo acordado", instructions: "", paymentUrl: "", active: true, order: 3 }
];
