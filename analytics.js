// Keep search strings, fragments and submitted values out of analytics.
(() => {
  if (navigator.globalPrivacyControl || navigator.doNotTrack === "1") return;
  const id = "G-D2R7K0CH46";
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  gtag("js", new Date());
  gtag("config", id, {
    page_location: location.origin + location.pathname,
    page_referrer: document.referrer ? new URL(document.referrer).origin : "",
    allow_google_signals: false,
    allow_ad_personalization_signals: false
  });
  const tag = document.createElement("script");
  tag.src = "https://www.googletagmanager.com/gtag/js?id=" + id;
  tag.async = true;
  document.head.append(tag);
  document.addEventListener("click", e => {
    const link = e.target.closest("a");
    if (!link) return;
    if (link.matches(".project-view")) gtag("event", "project_view", { project: link.pathname.split("/").pop() });
    else if (link.hasAttribute("download") || /download cv/i.test(link.textContent)) gtag("event", "cv_download");
    else if (link.pathname === "/contact.html") gtag("event", "contact_click");
  });
})();
