// Collection page: choose a brand, then browse its garments by type.
(function () {
  const S = window.dcostaShared;
  const root = document.querySelector("#collection");
  const params = new URLSearchParams(location.search);
  const category = params.get("cat") === "men" ? "men" : "women";
  const brand = params.get("brand");

  function head(title, crumbs, count) {
    return `<header class="col-head">
      <p class="crumbs">${crumbs}</p>
      <h1>${title}</h1>
      <p class="col-count">${count}</p>
    </header>`;
  }

  function videoBand(videos) {
    if (!videos.length) return null;
    const item = videos[0];
    const band = document.createElement("section");
    band.className = "band band-video col-band";
    band.innerHTML = "<video muted loop playsinline preload=\"none\"></video>";
    S.bindVideo(band.querySelector("video"), item);
    band.appendChild(S.captionLink(item));
    return band;
  }

  function render(products) {
    const inCategory = products.filter((p) => p.category === category);
    const catName = S.categoryLabel(category);
    root.innerHTML = "";

    if (!brand) {
      document.title = `${catName} · DeCosta GS`;
      root.insertAdjacentHTML("beforeend", head(catName, `<a href="index.html">Inicio</a> / ${catName}`, `${inCategory.length} prendas · elige una marca`));
      const band = videoBand(S.collectVideos(inCategory));
      if (band) root.appendChild(band);
      const tiles = document.createElement("div");
      tiles.className = "brand-tiles";
      S.brandGroups(inCategory, category).forEach((group) => tiles.appendChild(S.brandTile(group)));
      root.appendChild(tiles);
      return;
    }

    const items = inCategory.filter((p) => S.brandOf(p) === brand);
    const brandName = S.brandLabel(brand);
    document.title = `${brandName} · ${catName} · DeCosta GS`;
    root.insertAdjacentHTML("beforeend", head(
      brandName,
      `<a href="index.html">Inicio</a> / <a href="${S.collectionUrl(category)}">${catName}</a> / ${brandName}`,
      `${items.length} prendas`,
    ));

    const band = videoBand(S.collectVideos(items));
    if (band) root.appendChild(band);

    const groups = new Map();
    items.forEach((product) => {
      const type = S.typeOf(product);
      if (!groups.has(type)) groups.set(type, []);
      groups.get(type).push(product);
    });
    const ordered = [...groups.entries()].sort((a, b) => (a[0] === S.OTHER) - (b[0] === S.OTHER) || b[1].length - a[1].length);

    if (!ordered.length) {
      root.insertAdjacentHTML("beforeend", "<p class=\"empty-category\">No hay prendas en esta marca por ahora.</p>");
      return;
    }

    const chips = document.createElement("nav");
    chips.className = "type-chips";
    chips.setAttribute("aria-label", "Tipos de prenda");
    chips.innerHTML = ordered.map(([type, list]) => `<a href="#tipo-${S.slug(type)}">${type} <span>${list.length}</span></a>`).join("");
    root.appendChild(chips);

    ordered.forEach(([type, list]) => {
      const section = document.createElement("section");
      section.className = "type-section";
      section.id = `tipo-${S.slug(type)}`;
      section.innerHTML = `<div class="section-heading"><h2>${type}</h2><p>${list.length} ${list.length === 1 ? "prenda" : "prendas"}</p></div><div class="grid"></div>`;
      const grid = section.querySelector(".grid");
      list.forEach((product) => grid.appendChild(window.dcostaCreateCard(product)));
      root.appendChild(section);
    });
  }

  let first = true;
  window.dcostaRenderPage = function (products) {
    render(products);
    if (first) {
      first = false;
      requestAnimationFrame(() => {
        const target = sessionStorage.getItem("dcosta-return-product-name");
        const card = target && [...document.querySelectorAll(".card")].find((c) => c.dataset.productName === target);
        if (card) card.scrollIntoView({ block: "center" });
      });
    }
  };
})();
