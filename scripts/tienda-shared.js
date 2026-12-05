// Helpers shared by the home page and the collection pages.
(function () {
  const BRAND_NAMES = { "Object Collectors Item": "Object" };
  const TYPE_LABELS = {
    camiseta: "Camisetas", camisa: "Camisas", top: "Tops", pantalón: "Pantalones", pantalon: "Pantalones",
    shorts: "Shorts", sudadera: "Sudaderas", pulóveres: "Pulóveres", vestido: "Vestidos", chaqueta: "Chaquetas",
    vaqueros: "Vaqueros", blazer: "Blazers", falda: "Faldas", minifalda: "Faldas", abrigo: "Abrigos",
    cárdigan: "Cárdigans", traje: "Trajes", calcetines: "Calcetines", bañador: "Bañadores", cinturón: "Cinturones",
    chaleco: "Chalecos", blusa: "Blusas", polo: "Polos", bomber: "Chaquetas", parka: "Abrigos", leggings: "Leggings",
  };
  const OTHER = "Otras prendas";

  const brandLabel = (brand) => BRAND_NAMES[brand] || brand;
  const slug = (value) => String(value).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const typeOf = (product) => TYPE_LABELS[String(product.name || "").trim().split(/\s+/)[0].toLowerCase()] || OTHER;
  const brandOf = (product) => (product.badge && !/disponible|nuevo|favorito|básico|basico|últimas/i.test(product.badge) ? product.badge : "Otras marcas");
  const categoryLabel = (category) => ({ women: "Mujer", men: "Hombre" }[category] || category);
  const collectionUrl = (category, brand) =>
    `coleccion.html?cat=${encodeURIComponent(category)}${brand ? `&brand=${encodeURIComponent(brand)}` : ""}`;

  // A short, small copy of a Cloudinary video for autoplay in the page.
  function clip(url, width = 1280) {
    const match = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload\/)(.+)$/.exec(String(url || ""));
    return match ? `${match[1]}q_auto:eco,vc_auto,c_limit,w_${width},du_10/${match[2].replace(/\.(mov|webm)$/i, ".mp4")}` : url;
  }

  function collectVideos(products) {
    const list = [];
    products.forEach((product) => {
      (product.images || []).filter((src) => isVideoUrl(src)).forEach((url) => list.push({ url, product }));
    });
    return list;
  }

  // Videos play only while on screen.
  const watcher = "IntersectionObserver" in window
    ? new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          const video = entry.target;
          if (entry.isIntersecting) {
            if (!video.src && video.dataset.src) video.src = video.dataset.src;
            video.play().catch(() => {});
          } else {
            video.pause();
          }
        });
      }, { rootMargin: "200px" })
    : null;

  function bindVideo(video, item, width = 1280) {
    video.dataset.src = clip(item.url, width);
    video.poster = videoPoster(item.url, width);
    video.muted = true;
    watcher ? watcher.observe(video) : (video.src = video.dataset.src);
  }

  function captionLink(item) {
    const product = item.product;
    const link = document.createElement("a");
    link.className = "band-link";
    link.href = collectionUrl(product.category, brandOf(product));
    link.textContent = `${brandLabel(brandOf(product))} — ${product.name}`;
    return link;
  }

  function brandGroups(products, category) {
    const groups = new Map();
    products.filter((p) => !category || p.category === category).forEach((product) => {
      const brand = brandOf(product);
      if (!groups.has(brand)) groups.set(brand, { brand, category: product.category, items: [] });
      groups.get(brand).items.push(product);
    });
    return [...groups.values()].sort((a, b) => b.items.length - a.items.length);
  }

  function brandTile(group) {
    const cover = group.items.find((p) => p.image && !isVideoUrl(p.image)) || group.items[0];
    const link = document.createElement("a");
    link.className = "brand-tile";
    link.href = collectionUrl(group.category, group.brand);
    link.innerHTML = `
      <img src="${imageAt(cover.image, 900)}" alt="" loading="lazy" data-fallback-src="${cover.fallbackImage || "/assets/photos/women-01.jpg"}">
      <span class="brand-tile-name">${brandLabel(group.brand)}</span>
      <span class="brand-tile-meta">${categoryLabel(group.category)} · ${group.items.length} prendas</span>`;
    return link;
  }

  window.dcostaShared = { brandLabel, slug, typeOf, brandOf, categoryLabel, collectionUrl, clip, collectVideos, bindVideo, captionLink, brandGroups, brandTile, OTHER };
})();
