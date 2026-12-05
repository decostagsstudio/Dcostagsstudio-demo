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

  // Whole video, good quality, never trimmed (Cloudinary makes the web copy).
  function clip(url, width = 1280) {
    const match = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload\/)(.+)$/.exec(String(url || ""));
    return match ? `${match[1]}q_auto:good,vc_auto,c_limit,w_${width}/${match[2].replace(/\.(mov|webm)$/i, ".mp4")}` : url;
  }

  // The supplier sometimes ships the same clip twice (a "_1" copy in lower resolution): keep one.
  const clipKey = (url) => String(url).split("/").pop().replace(/_\d+(?=-\d{8,}-)/, "").replace(/-\d{8,}-\d+(?=\.)/, "");
  function dedupeVideos(urls) {
    const chosen = new Map();
    urls.forEach((url) => {
      const key = clipKey(url);
      const plain = !/_\d+-\d{8,}-/.test(String(url).split("/").pop());
      if (!chosen.has(key) || (plain && !chosen.get(key).plain)) chosen.set(key, { url, plain });
    });
    return [...chosen.values()].map((entry) => entry.url);
  }

  function collectVideos(products) {
    const list = [];
    products.forEach((product) => {
      dedupeVideos((product.images || []).filter((src) => isVideoUrl(src))).forEach((url) => list.push({ url, product }));
    });
    return list;
  }

  // Which way up is each video? The poster tells us without downloading the video.
  function probe(items) {
    return Promise.all(items.map((item) => new Promise((resolve) => {
      const image = new Image();
      const done = (portrait) => resolve({ ...item, portrait });
      const timer = setTimeout(() => done(true), 4000);
      image.onload = () => { clearTimeout(timer); done(image.naturalHeight >= image.naturalWidth); };
      image.onerror = () => { clearTimeout(timer); done(true); };
      image.src = videoPoster(item.url, 120);
    })));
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
      }, { rootMargin: "300px" })
    : null;

  // Does this video have a sound track? Read the original file's index (at the start or the end of the file).
  const audioCache = new Map();
  async function readRange(src, range) {
    const response = await fetch(src, { headers: { Range: range } });
    return new TextDecoder("latin1").decode(new Uint8Array(await response.arrayBuffer()));
  }
  function hasAudio(src) {
    if (!audioCache.has(src)) {
      audioCache.set(src, (async () => {
        try {
          let text = await readRange(src, "bytes=0-524287");
          if (!text.includes("moov")) text = await readRange(src, "bytes=-1048576");
          return text.includes("soun");
        } catch {
          return false;
        }
      })());
    }
    return audioCache.get(src);
  }

  // Browsers only autoplay muted videos: a button turns the sound on (one video at a time).
  function addControls(host, video, sourceUrl) {
    const bar = document.createElement("div");
    bar.className = "vcontrols";
    bar.hidden = true;
    bar.innerHTML = `<button class="vbtn" type="button" data-sound aria-pressed="false" aria-label="Activar sonido">Sonido</button>`;
    bar.querySelector("[data-sound]").addEventListener("click", (event) => {
      const turnOn = video.muted;
      document.querySelectorAll("video").forEach((other) => { other.muted = true; });
      document.querySelectorAll(".vbtn[data-sound]").forEach((btn) => {
        btn.setAttribute("aria-pressed", "false");
        btn.textContent = "Sonido";
      });
      if (turnOn) {
        video.muted = false;
        video.volume = 1;
        video.play().catch(() => {});
        event.currentTarget.setAttribute("aria-pressed", "true");
        event.currentTarget.textContent = "Silenciar";
      }
    });
    host.appendChild(bar);
    // The button only appears on videos that really have sound.
    hasAudio(sourceUrl).then((audible) => { bar.hidden = !audible; });
  }

  function bindVideo(video, item, width = 1280) {
    video.dataset.src = clip(item.url, width);
    video.poster = videoPoster(item.url, Math.min(width, 1200));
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

  function videoFigure(item, className, width) {
    const figure = document.createElement("figure");
    figure.className = className;
    figure.style.setProperty("--poster", `url("${videoPoster(item.url, 200)}")`);
    figure.innerHTML = "<video muted loop playsinline preload=\"none\"></video>";
    bindVideo(figure.querySelector("video"), item, width);
    figure.appendChild(captionLink(item));
    addControls(figure, figure.querySelector("video"), item.url);
    return figure;
  }

  // Portrait videos in rows of up to three, landscape ones as full-width bands. Nothing is cropped.
  function videoBlocks(items, { portraitFirst = true } = {}) {
    const fragment = document.createDocumentFragment();
    const portrait = items.filter((i) => i.portrait);
    const landscape = items.filter((i) => !i.portrait);
    const rails = [];
    for (let i = 0; i < portrait.length; i += 3) {
      const chunk = portrait.slice(i, i + 3);
      const rail = document.createElement("section");
      rail.className = `vrail vrail-${chunk.length}`;
      rail.setAttribute("aria-label", "Vídeos");
      chunk.forEach((item) => rail.appendChild(videoFigure(item, "vtile", 1080)));
      rails.push(rail);
    }
    const bands = landscape.map((item) => {
      const band = document.createElement("section");
      band.className = "vband-wrap";
      band.appendChild(videoFigure(item, "vband", 1920));
      return band;
    });
    // Alternate: row, band, row, band…
    const order = [];
    const first = portraitFirst ? rails : bands;
    const second = portraitFirst ? bands : rails;
    for (let i = 0; i < Math.max(first.length, second.length); i++) {
      if (first[i]) order.push(first[i]);
      if (second[i]) order.push(second[i]);
    }
    order.forEach((node) => fragment.appendChild(node));
    return fragment;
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
      <img src="${imageAt(cover.image, 1200)}" srcset="${imageSrcset(cover.image, [600, 900, 1200])}" sizes="(max-width: 760px) 100vw, 25vw" alt="" loading="lazy" data-fallback-src="${cover.fallbackImage || "/assets/photos/women-01.jpg"}">
      <span class="brand-tile-name">${brandLabel(group.brand)}</span>
      <span class="brand-tile-meta">${categoryLabel(group.category)} · ${group.items.length} prendas</span>`;
    return link;
  }

  window.dcostaShared = { brandLabel, slug, typeOf, brandOf, categoryLabel, collectionUrl, clip, collectVideos, dedupeVideos, addControls, probe, bindVideo, captionLink, videoBlocks, brandGroups, brandTile, OTHER };
})();
