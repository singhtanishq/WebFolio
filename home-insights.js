(() => {
  "use strict";
  const grid = document.getElementById("home-insights-grid");
  const status = document.getElementById("home-insights-status");
  if (!grid || !status) return;

  const safePath = (value, pattern) => {
    try {
      const url = new URL(value, location.origin);
      return url.origin === location.origin && pattern.test(url.pathname) ? url.pathname : null;
    } catch { return null; }
  };
  const articlePath = value => safePath(value, /^\/blogs\/articles\/[a-z0-9-]+\/$/i);
  const coverPath = value => safePath(value, /^\/blogs\/covers\/[a-z0-9.-]+\.webp$/i);
  const read = (node, selector) => node.querySelector(selector)?.textContent.trim() || "";
  const make = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    return el;
  };
  async function load() {
    status.textContent = "Loading the latest articles…";
    try {
      const response = await fetch("/blogs/", { headers: { Accept: "text/html" }, signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error("Blog listing unavailable");
      const doc = new DOMParser().parseFromString(await response.text(), "text/html");
      const items = [...doc.querySelectorAll(".blog-card")].map(card => ({
        url: articlePath(card.querySelector("h2 a")?.getAttribute("href")),
        title: read(card, "h2 a"),
        description: read(card, ".blog-sub"),
        category: read(card, ".blog-tag"),
        date: read(card, ".blog-meta"),
        cover: coverPath(card.querySelector(".blog-card-cover")?.getAttribute("src"))
      })).filter(item => item.url && item.title).slice(0, 3);
      if (!items.length) throw new Error("No articles");
      render(items);
    } catch {
      try {
        const response = await fetch("/blogs/feed.xml", { signal: AbortSignal.timeout(6000) });
        if (!response.ok) throw new Error("Feed unavailable");
        const doc = new DOMParser().parseFromString(await response.text(), "text/xml");
        const items = [...doc.querySelectorAll("item")].map(item => {
          const date = new Date(read(item, "pubDate"));
          return { url: articlePath(read(item, "link")), title: read(item, "title"), description: read(item, "description"), date: Number.isNaN(+date) ? "" : date.toISOString().slice(0, 10) };
        }).filter(item => item.url && item.title).slice(0, 3);
        if (!items.length) throw new Error("No articles");
        render(items);
      } catch {
        status.textContent = "Read the latest published articles in Insights.";
      }
    }
  }
  function render(items) {
    const fragment = document.createDocumentFragment();
    for (const item of items) {
      const card = make("article", "home-card home-insight glass");
      if (item.cover) {
        const img = make("img", "home-insight-cover");
        img.src = item.cover;
        img.alt = "";
        img.width = 960;
        img.height = 540;
        img.loading = "lazy";
        img.decoding = "async";
        img.addEventListener("error", () => img.remove(), { once: true });
        card.append(img);
      }
      const copy = make("div", "home-insight-copy");
      const meta = make("p", "home-meta", [item.category, item.date].filter(Boolean).join(" · "));
      if (meta.textContent) copy.append(meta);
      const heading = make("h3");
      const title = make("a", "", item.title);
      title.href = item.url;
      heading.append(title);
      copy.append(heading);
      if (item.description) copy.append(make("p", "", item.description));
      const link = make("a", "home-text-link", "Read article →");
      link.href = item.url;
      link.setAttribute("aria-label", "Read article — " + item.title);
      copy.append(link);
      card.append(copy);
      fragment.append(card);
    }
    grid.replaceChildren(fragment);
    grid.hidden = false;
    status.hidden = true;
  }
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      load();
    }, { rootMargin: "500px" });
    observer.observe(document.getElementById("insights-preview"));
  } else { load(); }
})();
