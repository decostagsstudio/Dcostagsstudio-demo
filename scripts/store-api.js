const DCOSTA_RUNTIME_CONFIG = window.DCOSTA_CONFIG || {};
const DCOSTA_DEFAULT_API_BASE_URL = (
  window.location.protocol === "file:" ||
  (["localhost", "127.0.0.1"].includes(window.location.hostname) && window.location.port !== "4000")
)
  ? "http://localhost:4000/api"
  : "/api";
const DCOSTA_API_BASE_URL = DCOSTA_RUNTIME_CONFIG.apiBaseUrl || DCOSTA_DEFAULT_API_BASE_URL;
const DCOSTA_IS_BACKEND_ORIGIN = window.location.port === "4000" || window.location.hostname.endsWith(".onrender.com");
const DCOSTA_PUBLIC_FRONTEND_HOSTS = new Set([
  "dcostagsstudio-demo.vercel.app",
  "dcostagsstudio.com",
  "www.dcostagsstudio.com",
]);
const DCOSTA_IS_PUBLIC_FRONTEND_ORIGIN =
  DCOSTA_PUBLIC_FRONTEND_HOSTS.has(window.location.hostname) ||
  window.location.hostname.endsWith(".vercel.app");
const DCOSTA_DATA_SOURCE = String(
  DCOSTA_RUNTIME_CONFIG.dataSource ||
  (DCOSTA_RUNTIME_CONFIG.apiBaseUrl || DCOSTA_IS_BACKEND_ORIGIN || DCOSTA_IS_PUBLIC_FRONTEND_ORIGIN ? "api" : "local"),
).toLowerCase();
const DCOSTA_LEGAL_VERSION = "2026-05-23";

const DCOSTA_STORAGE_KEYS = {
  catalog: "dcosta-catalog",
  cart: "dcosta-cart",
  favorites: "dcosta-favorites",
  orders: "dcosta-orders",
  auth: "dcosta-auth",
  selectedProduct: "dcosta-selected-product",
  returnProduct: "dcosta-return-product-name",
};

const DCOSTA_CATEGORY_LABELS = {
  men: "Hombre",
  women: "Mujer",
  wallets: "Carteras",
  bags: "Bolsos",
};

// Folder that contains /assets, worked out from this script's own URL so that
// photos load both from a web server and when index.html is opened by double-click.
const DCOSTA_ASSET_ROOT = (() => {
  try {
    return new URL("../", document.currentScript?.src || window.location.href).href;
  } catch {
    return "/";
  }
})();

function assetUrl(source) {
  if (typeof source !== "string") return source;
  if (source.startsWith("/assets/")) return DCOSTA_ASSET_ROOT + source.slice(1);
  if (source.startsWith("assets/")) return DCOSTA_ASSET_ROOT + source;
  return source;
}

function localPhotoSet(prefix, count) {
  return Array.from({ length: count }, (_, i) => `/assets/photos/${prefix}-${String(i + 1).padStart(2, "0")}.jpg`);
}

const DCOSTA_CATEGORY_IMAGES = {
  men: localPhotoSet("men", 10),
  women: localPhotoSet("women", 10),
  wallets: localPhotoSet("wallets", 5),
  bags: localPhotoSet("bags", 10),
  default: localPhotoSet("women", 10),
};

function isDemoExternalImage(source = "") {
  return /images\.(pexels|unsplash)\.com|upload\.wikimedia\.org/i.test(String(source));
}

function fallbackImageForCategory(category, index = 0) {
  const images = DCOSTA_CATEGORY_IMAGES[category] || DCOSTA_CATEGORY_IMAGES.default;
  return assetUrl(images[Math.abs(index) % images.length]);
}

function normalizeImageSource(source, category, index = 0) {
  if (!source || isDemoExternalImage(source)) {
    return fallbackImageForCategory(category, index);
  }
  return assetUrl(source);
}

// Position of a product inside its category ("women-3" -> 2), so each product
// gets its own photo instead of all sharing the first one.
function productPhotoIndex(product) {
  const match = String(product?.id || "").match(/-(\d+)$/);
  if (match) return Number(match[1]) - 1;
  return [...String(product?.name || "")].reduce((sum, char) => sum + char.charCodeAt(0), 0);
}

function photoCandidatesFor(image) {
  const fallback = image.dataset.fallbackSrc || "";
  const category = Object.keys(DCOSTA_CATEGORY_IMAGES).find((key) => fallback.includes(`/photos/${key}-`)) || "default";
  return [fallback, ...DCOSTA_CATEGORY_IMAGES[category], ...DCOSTA_CATEGORY_IMAGES.default]
    .filter(Boolean)
    .map(assetUrl);
}

// Cloudinary photos are stored large (up to 1500px). Ask Cloudinary for a
// smaller copy where the photo is shown small; other URLs are left as they are.
function imageAt(url, width) {
  const source = String(url || "");
  const match = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(?!f_auto)(.+)$/.exec(source);
  return match ? `${match[1]}f_auto,q_auto,c_limit,w_${width}/${match[2]}` : source;
}

function imageSrcset(url, widths) {
  const source = String(url || "");
  if (!/^https:\/\/res\.cloudinary\.com\//.test(source)) return "";
  return widths.map((w) => `${imageAt(source, w)} ${w}w`).join(", ");
}

// Product videos live in the same "images" list as photos.
function isVideoUrl(url) {
  return /\/video\/upload\/|\.(mp4|mov|webm)(\?|$)/i.test(String(url || ""));
}

// Compressed copy for the web (a 30 MB original becomes a few MB).
function videoAt(url, width = 720) {
  const source = String(url || "");
  const match = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload\/)(?!q_auto)(.+)$/.exec(source);
  return match ? `${match[1]}q_auto,vc_auto,c_limit,w_${width}/${match[2].replace(/\.(mov|webm)$/i, ".mp4")}` : source;
}

// First frame of a Cloudinary video, as a photo.
function videoPoster(url, width = 600) {
  const source = String(url || "");
  const match = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload\/)(.+)\.[a-z0-9]+$/i.exec(source);
  return match ? `${match[1]}so_0,f_jpg,q_auto,c_limit,w_${width}/${match[2]}.jpg` : "";
}

window.dcostaImageAt = imageAt;
window.dcostaIsVideoUrl = isVideoUrl;
window.dcostaImageSrcset = imageSrcset;

// When a photo fails, try other photos of the same category; if none load,
// drop the broken image and let the page show a clean placeholder.
window.addEventListener("error", (event) => {
  const image = event.target;
  if (!(image instanceof HTMLImageElement) || image.dataset.noFallback !== undefined) return;
  if (image.getAttribute("srcset")) {
    // First retry the plain src, without the responsive variants.
    image.removeAttribute("srcset");
    return;
  }
  const tried = new Set((image.dataset.triedSrcs || "").split("|").filter(Boolean));
  tried.add(image.src);
  const next = photoCandidatesFor(image).find((candidate) => !tried.has(new URL(candidate, window.location.href).href));
  if (next) {
    image.dataset.triedSrcs = [...tried].join("|");
    image.src = next;
    return;
  }
  image.removeAttribute("src");
  image.classList.add("is-missing");
  image.closest(".card-media, .product-media, .cart-item, .favorite-item, .search-result, .related-card")?.classList.add("has-missing-image");
}, true);

function buildSizeStock(product) {
  if (product?.sizeStock && typeof product.sizeStock === "object" && Object.keys(product.sizeStock).length) {
    return Object.entries(product.sizeStock).reduce((acc, [size, qty]) => {
      acc[String(size)] = Math.max(0, Number(qty || 0));
      return acc;
    }, {});
  }

  const units = String(product?.stock || "").toLowerCase().includes("pocas") ? 2 : 8;
  return (Array.isArray(product?.sizes) ? product.sizes : []).reduce((acc, size) => {
    acc[String(size)] = units;
    return acc;
  }, {});
}

function normalizeProduct(product, category = product?.category) {
  const normalizedCategory = category || product?.category || "default";
  const photoIndex = productPhotoIndex(product);
  const image = normalizeImageSource(product?.image, normalizedCategory, photoIndex);
  const sourceImages = Array.isArray(product?.images) && product.images.length ? product.images : [image];
  return {
    ...product,
    category: normalizedCategory,
    categoryLabel: product?.categoryLabel || DCOSTA_CATEGORY_LABELS[normalizedCategory] || normalizedCategory || "",
    image,
    images: sourceImages.map((source, index) => normalizeImageSource(source, normalizedCategory, photoIndex + index)),
    fallbackImage: fallbackImageForCategory(normalizedCategory, photoIndex + 1),
    sizes: Array.isArray(product?.sizes) ? product.sizes : [],
    sizeStock: buildSizeStock(product),
  };
}

function readStorage(key, fallback = []) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function buildCatalog(productsByCategory = window.DCOSTA_PRODUCTS_BY_CATEGORY || {}) {
  return Object.entries(productsByCategory).flatMap(([category, items]) =>
    items.map((product) => normalizeProduct(product, category)),
  );
}

async function requestJson(path, options = {}) {
  const auth = readStorage(DCOSTA_STORAGE_KEYS.auth, null);
  const bearer = auth?.token ? { Authorization: `Bearer ${auth.token}` } : {};
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
  const response = await fetch(`${DCOSTA_API_BASE_URL}${path}`, {
    headers: {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...bearer,
      ...(options.headers || {}),
    },
    ...options,
  });

  if (response.status === 204) {
    return null;
  }

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const error = new Error(payload?.message || `API request failed: ${response.status}`);
    error.statusCode = response.status;
    error.details = payload?.details || null;
    throw error;
  }

  return payload;
}

function logApiFallback(scope, error) {
  console.warn(`[DCOSTA_STORE_API] Fallback local en ${scope}:`, error?.message || error);
}

async function loginAdmin(email, password) {
  if (DCOSTA_DATA_SOURCE !== "api") {
    const payload = { token: "local-mode-token", user: { email, role: "director" } };
    writeStorage(DCOSTA_STORAGE_KEYS.auth, payload);
    return payload;
  }

  const payload = await requestJson("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  writeStorage(DCOSTA_STORAGE_KEYS.auth, payload);
  return payload;
}

function logoutAdmin() {
  localStorage.removeItem(DCOSTA_STORAGE_KEYS.auth);
}

function getAuthSession() {
  return readStorage(DCOSTA_STORAGE_KEYS.auth, null);
}

function getLocalProducts() {
  const storedCatalog = readStorage(DCOSTA_STORAGE_KEYS.catalog, null);
  const catalog = storedCatalog || buildCatalog();
  return catalog.map((product) => normalizeProduct(product));
}

async function getProducts() {
  if (DCOSTA_DATA_SOURCE === "api") {
    try {
      return await requestJson("/products");
    } catch (error) {
      logApiFallback("getProducts", error);
      return getLocalProducts();
    }
  }

  return getLocalProducts();
}

async function getProductById(id) {
  if (DCOSTA_DATA_SOURCE === "api") {
    const products = await getProducts();
    return products.find((product) => product.id === id || product.name === id) || null;
  }

  const products = await getProducts();
  return products.find((product) => product.id === id || product.name === id) || null;
}

async function saveCatalog(products, options = {}) {
  if (DCOSTA_DATA_SOURCE === "api") {
    try {
      return await requestJson("/products/bulk", {
        method: "PUT",
        body: JSON.stringify({ products }),
      });
    } catch (error) {
      logApiFallback("saveCatalog", error);
      if (options.requireApi) {
        throw error;
      }
      writeStorage(DCOSTA_STORAGE_KEYS.catalog, products);
      return products;
    }
  }

  if (options.requireApi) {
    throw new Error("API mode is required to save catalog.");
  }

  writeStorage(DCOSTA_STORAGE_KEYS.catalog, products);
  return products;
}

async function uploadProductImages(files) {
  const items = Array.from(files || []);
  if (!items.length) {
    return { urls: [], images: [] };
  }

  if (DCOSTA_DATA_SOURCE !== "api") {
    throw new Error("Cloudinary upload requires API mode.");
  }

  const formData = new FormData();
  items.forEach((file) => {
    formData.append("images", file);
  });

  return requestJson("/products/images", {
    method: "POST",
    body: formData,
  });
}

async function uploadProductVideo(file) {
  if (DCOSTA_DATA_SOURCE !== "api") {
    throw new Error("Cloudinary upload requires API mode.");
  }

  const formData = new FormData();
  formData.append("video", file);
  return requestJson("/products/videos", {
    method: "POST",
    body: formData,
  });
}

async function getCart() {
  // Temporal: carrito sigue en local hasta crear módulo backend de cart.
  return readStorage(DCOSTA_STORAGE_KEYS.cart, []).map((item) => normalizeProduct(item));
}

async function saveCart(cart) {
  // Temporal: carrito sigue en local hasta crear módulo backend de cart.
  writeStorage(DCOSTA_STORAGE_KEYS.cart, cart);
  return cart;
}

async function getFavorites() {
  // Temporal: favoritos sigue en local hasta crear módulo backend de favorites.
  return readStorage(DCOSTA_STORAGE_KEYS.favorites, []).map((item) => normalizeProduct(item));
}

async function saveFavorites(favorites) {
  // Temporal: favoritos sigue en local hasta crear módulo backend de favorites.
  writeStorage(DCOSTA_STORAGE_KEYS.favorites, favorites);
  return favorites;
}

async function getOrders() {
  if (DCOSTA_DATA_SOURCE === "api") {
    try {
      return await requestJson("/orders");
    } catch (error) {
      logApiFallback("getOrders", error);
      return readStorage(DCOSTA_STORAGE_KEYS.orders, []);
    }
  }

  return readStorage(DCOSTA_STORAGE_KEYS.orders, []);
}

async function createOrder(order) {
  if (DCOSTA_DATA_SOURCE === "api") {
    try {
      const created = await requestJson("/orders", {
        method: "POST",
        body: JSON.stringify(order),
      });
      const orders = readStorage(DCOSTA_STORAGE_KEYS.orders, []);
      writeStorage(DCOSTA_STORAGE_KEYS.orders, [created, ...orders]);
      return created;
    } catch (error) {
      logApiFallback("createOrder", error);
    }
  }

  const orders = readStorage(DCOSTA_STORAGE_KEYS.orders, []);
  const nextOrder = {
    ...order,
    id: order.id || `DC-${Date.now().toString().slice(-6)}`,
    createdAt: order.createdAt || new Date().toISOString(),
  };
  writeStorage(DCOSTA_STORAGE_KEYS.orders, [nextOrder, ...orders]);
  return nextOrder;
}

async function saveOrders(orders) {
  if (DCOSTA_DATA_SOURCE === "api") {
    try {
      return await requestJson("/orders", {
        method: "PUT",
        body: JSON.stringify({ items: orders }),
      });
    } catch (error) {
      logApiFallback("saveOrders", error);
      writeStorage(DCOSTA_STORAGE_KEYS.orders, orders);
      return orders;
    }
  }

  writeStorage(DCOSTA_STORAGE_KEYS.orders, orders);
  return orders;
}

window.DCOSTA_STORE_API = {
  dataSource: DCOSTA_DATA_SOURCE,
  apiBaseUrl: DCOSTA_API_BASE_URL,
  buildCatalog,
  getProducts,
  getProductById,
  saveCatalog,
  uploadProductImages,
  uploadProductVideo,
  getCart,
  saveCart,
  getFavorites,
  saveFavorites,
  getOrders,
  createOrder,
  saveOrders,
  loginAdmin,
  logoutAdmin,
  getAuthSession,
  keys: DCOSTA_STORAGE_KEYS,
  categoryLabels: DCOSTA_CATEGORY_LABELS,
  legalVersion: DCOSTA_LEGAL_VERSION,
};
