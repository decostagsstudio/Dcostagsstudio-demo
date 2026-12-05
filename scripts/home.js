// Home page: a video first, then doors into the sections. All videos show, whole.
(function () {
  const S = window.dcostaShared;
  let rendered = false;

  async function renderPage(products) {
    const hero = document.querySelector("#hero-video");
    const all = await S.probe(S.collectVideos(products));
    const narrow = window.matchMedia("(max-width: 760px)").matches;
    const heroItem = narrow ? (all.find((v) => v.portrait) || all[0]) : (all.find((v) => !v.portrait) || all[0]);

    if (heroItem) {
      hero.poster = videoPoster(heroItem.url, 1600);
      hero.src = S.clip(heroItem.url, heroItem.portrait ? 1080 : 1920);
      hero.classList.toggle("is-portrait", heroItem.portrait);
      hero.play().catch(() => {});
      S.addControls(document.querySelector(".hero"), hero, heroItem.url);
    } else {
      document.querySelector(".hero").classList.add("hero-still");
      hero.remove();
    }

    // The other videos, split between two places on the page (portrait rows and landscape bands alternate).
    const rest = all.filter((v) => v !== heroItem);
    const half = Math.ceil(rest.length / 2);
    document.querySelector("#video-a").replaceChildren(S.videoBlocks(rest.slice(0, half)));
    document.querySelector("#video-b").replaceChildren(S.videoBlocks(rest.slice(half), { portraitFirst: false }));

    const tiles = document.querySelector("#brand-tiles");
    tiles.innerHTML = "";
    S.brandGroups(products).forEach((group) => tiles.appendChild(S.brandTile(group)));

    const still = (category, index) => products.filter((p) => p.category === category && p.image && !isVideoUrl(p.image))[index];
    const women = still("women", 1);
    const men = still("men", 0);
    if (women) document.querySelector(".duo-women").style.backgroundImage = `url("${imageAt(women.image, 1600)}")`;
    if (men) document.querySelector(".duo-men").style.backgroundImage = `url("${imageAt(men.image, 1600)}")`;
  }

  window.dcostaRenderPage = function (products) {
    if (rendered) return;
    rendered = true;
    renderPage(products);
  };
})();
