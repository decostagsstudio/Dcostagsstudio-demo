// Home page: a video first, then doors into the sections.
(function () {
  const S = window.dcostaShared;
  let rendered = false;

  window.dcostaRenderPage = function (products) {
    if (rendered) return;
    rendered = true;

    const videos = S.collectVideos(products);
    const hero = document.querySelector("#hero-video");
    if (videos.length) {
      hero.dataset.src = S.clip(videos[0].url, 1600);
      hero.poster = videoPoster(videos[0].url, 1600);
      hero.src = hero.dataset.src;
      hero.play().catch(() => {});
    } else {
      document.querySelector(".hero").classList.add("hero-still");
      hero.remove();
    }

    document.querySelectorAll("[data-video-slot]").forEach((slot, index) => {
      const item = videos.length ? videos[(index + 1) % videos.length] : null;
      if (!item) {
        slot.hidden = true;
        return;
      }
      slot.removeAttribute("aria-hidden");
      S.bindVideo(slot.querySelector("video"), item);
      slot.appendChild(S.captionLink(item));
    });

    const tiles = document.querySelector("#brand-tiles");
    tiles.innerHTML = "";
    S.brandGroups(products).forEach((group) => tiles.appendChild(S.brandTile(group)));

    const women = products.filter((p) => p.category === "women" && p.image && !isVideoUrl(p.image));
    const photo = document.querySelector("#split-photo");
    if (women[0]) {
      photo.style.backgroundImage = `url("${imageAt(women[0].image, 1200)}")`;
    }
    const womenTile = document.querySelector(".duo-women");
    const menTile = document.querySelector(".duo-men");
    const men = products.filter((p) => p.category === "men" && p.image && !isVideoUrl(p.image));
    if (women[1]) womenTile.style.backgroundImage = `url("${imageAt(women[1].image, 1200)}")`;
    if (men[0]) menTile.style.backgroundImage = `url("${imageAt(men[0].image, 1200)}")`;
  };
})();
