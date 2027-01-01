(() => {
  "use strict";

  const doc = document.documentElement;
  const body = document.body;
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];

  doc.classList.add("js");

  const preBar = $(".pre-bar i");
  const preCount = $(".pre-count");
  let preloaded = doc.classList.contains("loaded");

  function finishLoad() {
    if (preloaded) return;
    preloaded = true;
    doc.classList.add("loaded");
    startHeroTitle();
  }

  if (!prefersReduced && preBar && preCount) {
    let p = 0;
    const tick = setInterval(() => {
      p = Math.min(100, p + Math.random() * 16 + 6);
      preBar.style.width = p + "%";
      preCount.textContent = String(Math.floor(p)).padStart(3, "0") + " %";
      if (p >= 100) clearInterval(tick);
    }, 90);
  }

  window.addEventListener("load", () =>
    setTimeout(finishLoad, prefersReduced ? 0 : 350)
  );
  setTimeout(finishLoad, 2600);

  const cursorDot = $(".cursor-dot");
  const cursorRing = $(".cursor-ring");
  const cursorLabel = $(".cursor-label");

  if (cursorDot && cursorRing && finePointer && !prefersReduced) {
    doc.classList.add("has-cursor");
    let mx = innerWidth / 2;
    let my = innerHeight / 2;
    let rx = mx;
    let ry = my;
    let following = false;

    addEventListener("mousemove", (e) => {
      if (!following) {
        following = true;
        requestAnimationFrame(loop);
      }
      mx = e.clientX;
      my = e.clientY;
      cursorDot.style.transform = `translate(${mx}px, ${my}px) translate(-50%,-50%)`;
    });

    function loop() {
      rx += (mx - rx) * 0.16;
      ry += (my - ry) * 0.16;
      cursorRing.style.transform = `translate(${rx}px, ${ry}px) translate(-50%,-50%)`;
      following = Math.abs(mx - rx) + Math.abs(my - ry) > 0.1;
      if (following) requestAnimationFrame(loop);
    }
    loop();

    const hoverSel =
      "a, button, [role='button'], input, textarea, label, .skill-chip, .subnav-chip";

    document.addEventListener("mouseover", (e) => {
      const labelled = e.target.closest("[data-cursor]");

      if (labelled) {
        cursorLabel.textContent = labelled.dataset.cursor;
        cursorRing.classList.add("has-label");
        cursorRing.classList.remove("is-hover");
        return;
      }

      if (e.target.closest(hoverSel)) {
        cursorRing.classList.add("is-hover");
        cursorRing.classList.remove("has-label");
      }
    });

    document.addEventListener("mouseout", (e) => {
      if (e.target.closest("[data-cursor]")) {
        cursorRing.classList.remove("has-label");
      }

      if (e.target.closest(hoverSel)) {
        cursorRing.classList.remove("is-hover");
      }
    });

    document.addEventListener(
      "mousedown",
      () => (cursorRing.style.scale = "0.82")
    );

    document.addEventListener(
      "mouseup",
      () => (cursorRing.style.scale = "1")
    );
  }

  const header = $(".site-header");
  const progressBar = $(".scroll-progress i");
  const toTop = $(".to-top");
  const toTopRing = toTop ? toTop.querySelector("circle") : null;
  const RING_LEN = 163.4;
  const timelineWrap = $("#work .timeline");
  const tlFill = timelineWrap ? $(".tl-fill", timelineWrap) : null;
  const subnavChips = $$("[data-subnav]");

  let ticking = false;

  function onScroll() {
    const y = scrollY;

    if (header) header.classList.toggle("scrolled", y > 40);

    if (progressBar) {
      const max = doc.scrollHeight - innerHeight;
      progressBar.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
    }

    if (toTop) {
      toTop.classList.toggle("show", y > 560);

      if (toTopRing) {
        const max = doc.scrollHeight - innerHeight;
        toTopRing.style.strokeDashoffset =
          RING_LEN * (1 - (max > 0 ? y / max : 0));
      }
    }

    if (tlFill && timelineWrap) {
      const r = timelineWrap.getBoundingClientRect();
      const progress = (innerHeight * 0.62 - r.top) / r.height;
      tlFill.style.height =
        `${Math.max(0, Math.min(1, progress)) * 100}%`;
    }

    updateSubnav(y);
    ticking = false;
  }

  addEventListener(
    "scroll",
    () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(onScroll);
      }
    },
    { passive: true }
  );

  onScroll();

  if (toTop) {
    toTop.addEventListener("click", () =>
      scrollTo({ top: 0, behavior: "smooth" })
    );
  }

  function updateSubnav(y) {
    if (!subnavChips.length) return;

    const probe = y + innerHeight * 0.32;
    let currentId = null;

    subnavChips.forEach((chip) => {
      const target = document.getElementById(chip.dataset.subnav);

      if (target && target.offsetTop <= probe) {
        currentId = chip.dataset.subnav;
      }
    });

    subnavChips.forEach((chip) =>
      chip.classList.toggle(
        "active",
        chip.dataset.subnav === currentId
      )
    );
  }

  $$('a[href^="#"]').forEach((a) => {
    a.addEventListener("click", (e) => {
      const id = a.getAttribute("href");

      if (id.length < 2) return;

      const target = document.querySelector(id);

      if (!target) return;

      e.preventDefault();

      const top =
        target.getBoundingClientRect().top +
        scrollY -
        innerHeight * 0.06;

      scrollTo({
        top: Math.max(0, top),
        behavior: prefersReduced ? "auto" : "smooth",
      });

      closeDrawer();
      if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
      target.focus({ preventScroll: true });
    });
  });

  const burger = $(".burger");
  const drawer = $(".mobile-drawer");

  function openDrawer() {
    if (!drawer) return;

    drawer.inert = false;
    drawer.classList.add("open");
    burger.classList.add("active");
    burger.setAttribute("aria-expanded", "true");
    body.classList.add("no-scroll");
  }

  function closeDrawer() {
    if (!drawer) return;

    if (drawer.contains(document.activeElement)) burger?.focus({preventScroll: true});
    drawer.inert = true;
    drawer.classList.remove("open");

    if (burger) {
      burger.classList.remove("active");
      burger.setAttribute("aria-expanded", "false");
    }

    body.classList.remove("no-scroll");
  }

  if (burger && drawer) {
    drawer.inert = true;
    $$(".m-panel", drawer).forEach(panel => panel.inert = true);
    addEventListener("resize", () => {
      if (!burger.offsetWidth && drawer.classList.contains("open")) closeDrawer();
    });
    addEventListener("keydown", e => {
      if (e.key !== "Tab" || !drawer.classList.contains("open")) return;
      const links = [burger, ...$$("a,button", drawer).filter(el => el.offsetWidth && !el.closest("[inert]"))];
      const i = links.indexOf(document.activeElement);
      e.preventDefault();
      links[(i + (e.shiftKey ? -1 : 1) + links.length) % links.length].focus();
    });
    burger.addEventListener("click", () =>
      drawer.classList.contains("open")
        ? closeDrawer()
        : openDrawer()
    );

    $$(".m-link", drawer).forEach((l) =>
      l.addEventListener("click", closeDrawer)
    );
  }

  $$(".m-toggle").forEach((toggle) => {
    toggle.addEventListener("click", () => {
      const group = toggle.closest(".m-group");
      const isOpen = group.classList.contains("open");

      $$(".m-group.open").forEach((g) => {
        g.classList.remove("open");
        g.querySelector(".m-toggle")?.setAttribute("aria-expanded", "false");
      });
      if (!isOpen) group.classList.add("open");
      toggle.setAttribute("aria-expanded", String(!isOpen));
      $$(".m-panel").forEach(panel => panel.inert = !panel.closest(".m-group").classList.contains("open"));
    });
  });

  $$(".nav-drop > .drop-toggle").forEach((toggle) => {
    toggle.addEventListener("click", (e) => {
      e.preventDefault();

      const drop = toggle.closest(".nav-drop");
      const wasOpen = drop.classList.contains("open");

      $$(".nav-drop.open").forEach((d) => {
        d.classList.remove("open");
        d.querySelector(".drop-toggle")?.setAttribute("aria-expanded", "false");
      });

      if (!wasOpen) drop.classList.add("open");
      toggle.setAttribute("aria-expanded", String(!wasOpen));
    });
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".nav-drop")) {
      $$(".nav-drop.open").forEach((d) => {
        d.classList.remove("open");
        d.querySelector(".drop-toggle")?.setAttribute("aria-expanded", "false");
      });
    }
  });

  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;

        entry.target.classList.add("revealed");
        revealObserver.unobserve(entry.target);
      });
    },
    {
      threshold: 0.12,
      rootMargin: "0px 0px -40px 0px",
    }
  );

  $$("[data-reveal]").forEach((el) =>
    revealObserver.observe(el)
  );

  function animateCount(el) {
    const target = parseFloat(el.dataset.count);
    const decimals = parseInt(
      el.dataset.decimals || "0",
      10
    );
    const dur = 1500;
    const start = performance.now();

    function frame(now) {
      const t = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - t, 4);

      el.textContent = (target * eased).toFixed(decimals);

      if (t < 1) {
        requestAnimationFrame(frame);
      } else {
        el.textContent = target.toFixed(decimals);
      }
    }

    requestAnimationFrame(frame);
  }

  const countObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;

        animateCount(entry.target);
        countObserver.unobserve(entry.target);
      });
    },
    {
      threshold: 0.5,
    }
  );

  // Completed years since the supplied career start date, shared by home and About.
  $$("[data-experience-start]").forEach((el) => {
    const [year, month, date] = el.dataset.experienceStart.split("-").map(Number);
    const now = new Date();
    const beforeAnniversary = now.getMonth() + 1 < month ||
      (now.getMonth() + 1 === month && now.getDate() < date);
    const years = Math.max(0, now.getFullYear() - year - Number(beforeAnniversary));
    if (el.hasAttribute("data-count")) el.dataset.count = String(years);
    el.textContent = String(years);
  });

  $$("[data-count]").forEach((el) => {
    if (prefersReduced) {
      el.textContent = parseFloat(
        el.dataset.count
      ).toFixed(
        parseInt(el.dataset.decimals || "0", 10)
      );
    } else {
      el.textContent = "0";
      countObserver.observe(el);
    }
  });

  if (finePointer) {
    $$("[data-spot]").forEach((card) => {
      card.addEventListener("pointermove", (e) => {
        const r = card.getBoundingClientRect();

        card.style.setProperty(
          "--mx",
          `${e.clientX - r.left}px`
        );

        card.style.setProperty(
          "--my",
          `${e.clientY - r.top}px`
        );
      });
    });
  }

  if (finePointer && !prefersReduced) {
    $$("[data-tilt]").forEach((card) => {
      const strength =
        parseFloat(card.dataset.tilt) || 7;

      card.addEventListener("pointermove", (e) => {
        const r = card.getBoundingClientRect();

        const px =
          (e.clientX - r.left) / r.width - 0.5;

        const py =
          (e.clientY - r.top) / r.height - 0.5;

        card.style.transform =
          `perspective(900px) rotateX(${(-py * strength).toFixed(
            2
          )}deg) rotateY(${(px * strength).toFixed(
            2
          )}deg) translateY(-6px)`;
      });

      card.addEventListener("pointerleave", () => {
        card.style.transform = "";
      });
    });
  }

  if (finePointer && !prefersReduced) {
    $$("[data-magnetic]").forEach((el) => {
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect();

        const dx =
          e.clientX - (r.left + r.width / 2);

        const dy =
          e.clientY - (r.top + r.height / 2);

        el.style.translate =
          `${dx * 0.18}px ${dy * 0.28}px`;
      });

      el.addEventListener("pointerleave", () => {
        el.style.translate = "";
      });
    });
  }

  function startHeroTitle() {
    $$(".hero-title .wi").forEach((w) =>
      w.classList.add("in")
    );
  }

  const typeEl = $(".type-text");

  if (typeEl && !prefersReduced) {
    const words = JSON.parse(
      typeEl.dataset.words || "[]"
    );

    if (words.length) {
      let wi = 0;
      let ci = 0;
      let deleting = false;

      (function type() {
        const word = words[wi];

        typeEl.textContent = word.slice(0, ci);

        let delay = deleting ? 34 : 74;

        if (!deleting && ci === word.length) {
          delay = 2100;
          deleting = true;
        } else if (deleting && ci === 0) {
          deleting = false;
          wi = (wi + 1) % words.length;
          delay = 420;
        } else {
          ci += deleting ? -1 : 1;
        }

        setTimeout(type, delay);
      })();
    }
  }

  const codeBody = $(".code-body");

  if (codeBody) {
    const CODE = [
      [["tk-cm", "// hi, I'm Tanishq 👋"]],
      [
        ["tk-kw", "const "],
        ["tk-var", "tanishq"],
        ["tk-p", " = {"],
      ],
      [
        ["tk-k", "  role"],
        ["tk-p", ": "],
        ["tk-str", "'Software Developer'"],
        ["tk-p", ","],
      ],
      [
        ["tk-k", "  stack"],
        ["tk-p", ": ["],
        ["tk-str", "'React'"],
        ["tk-p", ", "],
        ["tk-str", "'Next.js'"],
        ["tk-p", ", "],
        ["tk-str", "'Node.js'"],
        ["tk-p", "],"],
      ],
      [
        ["tk-k", "  also"],
        ["tk-p", ": ["],
        ["tk-str", "'Selenium'"],
        ["tk-p", ", "],
        ["tk-str", "'Docker'"],
        ["tk-p", ", "],
        ["tk-str", "'K8s'"],
        ["tk-p", "],"],
      ],
      [
        ["tk-k", "  focus"],
        ["tk-p", ": "],
        ["tk-str", "'scalable web apps'"],
        ["tk-p", ","],
      ],
      [
        ["tk-k", "  openToWork"],
        ["tk-p", ": "],
        ["tk-kw", "true"],
        ["tk-p", ","],
      ],
      [["tk-p", "};"]],
      [["tk-cm", "// always shipping →"]],
      [
        ["tk-kw", "while"],
        ["tk-p", " ("],
        ["tk-var", "alive"],
        ["tk-p", ") { "],
        ["tk-var", "code"],
        ["tk-p", "(); "],
        ["tk-var", "ship"],
        ["tk-p", "(); "],
        ["tk-var", "learn"],
        ["tk-p", "(); }"],
      ],
    ];

    let line = 0;
    let token = 0;
    let char = 0;
    let currentSpan = null;
    let currentLineEl = null;

    const caret = document.createElement("span");
    caret.className = "type-caret small";

    let waiting = false, visible = true;
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && waiting) {
        waiting = false;
        typeCode();
      }
    }).observe(codeBody.parentElement);
    function typeCode() {
      if (!visible) {
        waiting = true;
        return;
      }
      if (line >= CODE.length) {
        setTimeout(() => {
          codeBody.innerHTML = "";
          line = 0;
          token = 0;
          char = 0;
          currentSpan = null;
          currentLineEl = null;
          typeCode();
        }, 4200);

        return;
      }

      if (!currentLineEl) {
        currentLineEl = document.createElement("div");

        const num = document.createElement("span");
        num.className = "ln";
        num.textContent =
          String(line + 1).padStart(2, " ") + "  ";

        currentLineEl.appendChild(num);
        codeBody.appendChild(currentLineEl);
        currentLineEl.appendChild(caret);
      }

      const tokens = CODE[line];

      if (token >= tokens.length) {
        line += 1;
        token = 0;
        char = 0;
        currentSpan = null;
        currentLineEl = null;

        setTimeout(typeCode, 90);
        return;
      }

      const [cls, text] = tokens[token];

      if (!currentSpan) {
        currentSpan = document.createElement("span");
        currentSpan.className = cls;

        currentLineEl.insertBefore(
          currentSpan,
          caret
        );
      }

      if (char < text.length) {
        currentSpan.textContent += text[char];
        char += 1;

        setTimeout(
          typeCode,
          14 + Math.random() * 26
        );
      } else {
        token += 1;
        char = 0;
        currentSpan = null;

        setTimeout(typeCode, 12);
      }
    }

    if (prefersReduced) {
      CODE.forEach((tokens, index) => {
        const row = document.createElement("div");
        const number = document.createElement("span");
        number.className = "ln";
        number.textContent = String(index + 1).padStart(2, " ") + "  ";
        row.appendChild(number);
        tokens.forEach(([cls, value]) => {
          const span = document.createElement("span");
          span.className = cls;
          span.textContent = value;
          row.appendChild(span);
        });
        codeBody.appendChild(row);
      });
    } else {
      typeCode();
    }
  }

  (function initParticles() {
    const canvas = $("#particles");

    if (!canvas || prefersReduced) return;

    const ctx = canvas.getContext("2d");

    if (!ctx) return;

    let w = 0;
    let h = 0;
    let pts = [];
    let raf = null;

    const mouse = {
      x: -9999,
      y: -9999,
    };

    function resize() {
      const rect =
        canvas.parentElement.getBoundingClientRect();

      const dpr = Math.min(devicePixelRatio || 1, 2);

      w = rect.width;
      h = rect.height;

      canvas.width = w * dpr;
      canvas.height = h * dpr;

      canvas.style.width = w + "px";
      canvas.style.height = h + "px";

      ctx.setTransform(
        dpr,
        0,
        0,
        dpr,
        0,
        0
      );

      const n = Math.min(
        120,
        Math.floor((w * h) / 15000)
      );

      pts = Array.from({ length: n }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.35,
        vy: (Math.random() - 0.5) * 0.35,
        r: Math.random() * 1.5 + 0.6,
      }));
    }

    function step() {
      ctx.clearRect(0, 0, w, h);

      for (const p of pts) {
        const dxm = mouse.x - p.x;
        const dym = mouse.y - p.y;
        const dm = Math.hypot(dxm, dym);

        if (dm < 170 && dm > 0.001) {
          p.vx += (dxm / dm) * 0.012;
          p.vy += (dym / dm) * 0.012;
        }

        p.x += p.vx;
        p.y += p.vy;

        const sp = Math.hypot(p.vx, p.vy);

        if (sp > 0.8) {
          p.vx = (p.vx / sp) * 0.8;
          p.vy = (p.vy / sp) * 0.8;
        }

        if (p.x < -20) p.x = w + 20;
        if (p.x > w + 20) p.x = -20;
        if (p.y < -20) p.y = h + 20;
        if (p.y > h + 20) p.y = -20;
      }

      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          const a = pts[i];
          const b = pts[j];

          const dx = a.x - b.x, dy = a.y - b.y;
          const square = dx * dx + dy * dy;
          if (square < 130 * 130) {
            const d = Math.sqrt(square);
            const alpha =
              (1 - d / 130) * 0.32;

            ctx.strokeStyle =
              `rgba(139, 92, 246, ${alpha.toFixed(3)})`;

            ctx.lineWidth = 1;

            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      for (const p of pts) {
        ctx.fillStyle =
          "rgba(190, 205, 255, 0.75)";

        ctx.beginPath();
        ctx.arc(
          p.x,
          p.y,
          p.r,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }

      raf = requestAnimationFrame(step);
    }

    const hero = canvas.closest(".hero");

    if (hero) {
      hero.addEventListener("pointermove", (e) => {
        const r = canvas.getBoundingClientRect();

        mouse.x = e.clientX - r.left;
        mouse.y = e.clientY - r.top;
      });

      hero.addEventListener("pointerleave", () => {
        mouse.x = -9999;
        mouse.y = -9999;
      });
    }

    let onscreen = true;
    function syncAnimation() {
      if (document.hidden || !onscreen) {
        cancelAnimationFrame(raf);
        raf = null;
      } else if (!raf) {
        raf = requestAnimationFrame(step);
      }
    }
    document.addEventListener("visibilitychange", syncAnimation);
    new IntersectionObserver(([entry]) => {
      onscreen = entry.isIntersecting;
      syncAnimation();
    }).observe(canvas);
    addEventListener("resize", resize);
    resize();
    syncAnimation();
  })();

  const cmdk = $(".cmdk");

  if (cmdk) {
    const input = $(".cmdk-input", cmdk);
    const list = $(".cmdk-list", cmdk);
    let previousFocus;
    cmdk.inert = true;
    list.id = "quick-results";
    list.setAttribute("aria-label", "Matching pages");
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-controls", list.id);
    input.setAttribute("aria-expanded", "false");
    input.setAttribute("aria-autocomplete", "list");

    const PAGES = [
      {
        label: "Home",
        path: "/",
        href: "/",
      },
      {
        label: "About Me",
        path: "/about",
        href: "about.html#bio",
      },
      {
        label: "Coding Profile",
        path: "/about",
        href: "about.html#coding",
      },
      {
        label: "Download CV",
        path: "/about",
        href: "about.html#download",
      },
      {
        label: "Work Experience",
        path: "/experience",
        href: "experience.html#work",
      },
      {
        label: "Education",
        path: "/experience",
        href: "experience.html#education",
      },
      {
        label: "Certifications",
        path: "/experience",
        href: "experience.html#certifications",
      },
      {
        label: "Achievements",
        path: "/experience",
        href: "experience.html#achievements",
      },
      {
        label: "Technical Skills",
        path: "/experience",
        href: "experience.html#skills",
      },
      {
        label: "Personal Projects",
        path: "/projects",
        href: "projects.html#personal",
      },
      {
        label: "Research Works",
        path: "/projects",
        href: "projects.html#research",
      },
      {
        label: "Open Source",
        path: "/projects",
        href: "projects.html#opensource",
      },
      {
        label: "Development Services",
        path: "/services",
        href: "services.html#products",
      },
      {
        label: "Consultancy",
        path: "/services",
        href: "services.html#consultancy",
      },
      {
        label: "Additional Services",
        path: "/services",
        href: "services.html#more",
      },
      {
        label: "Insights",
        path: "/blogs",
        href: "/blogs/",
      },
      {
        label: "Contact Me",
        path: "/contact",
        href: "contact.html",
      },
    ];

    let items = [];
    let active = 0;

    function renderList(q) {
      const query = q.trim().toLowerCase();

      items = PAGES.filter(
        (p) =>
          !query ||
          p.label.toLowerCase().includes(query) ||
          p.path.includes(query)
      );

      active = 0;

      input.removeAttribute("aria-activedescendant");
      if (!items.length) {
        list.innerHTML =
          `<div class="cmdk-empty">No results — try “projects” or “contact”.</div>`;

        return;
      }

      list.innerHTML = items
        .map(
          (p, i) => `
          <div class="cmdk-item ${
            i === active ? "active" : ""
          }" data-href="${p.href}" role="option" id="quick-${i}" aria-selected="${i === active}">
            <span>${p.label}</span>
            <span class="path">${p.path}</span>
          </div>`
        )
        .join("");
      input.setAttribute("aria-activedescendant", "quick-0");
    }

    function paintActive() {
      $$(".cmdk-item", list).forEach((el, i) =>
        el.classList.toggle(
          "active",
          i === active
        )
      );

      $$(".cmdk-item", list).forEach((opt, i) => opt.setAttribute("aria-selected", String(i === active)));
      const el = $$(".cmdk-item", list)[active];
      if (el) input.setAttribute("aria-activedescendant", el.id);

      if (el) {
        el.scrollIntoView({
          block: "nearest",
        });
      }
    }

    function openCmdk() {
      closeDrawer();
      previousFocus = document.activeElement;
      cmdk.inert = false;
      input.setAttribute("aria-expanded", "true");
      cmdk.classList.add("open");
      body.classList.add("no-scroll");
      input.value = "";
      renderList("");

      setTimeout(() => input.focus(), 60);
    }

    function closeCmdk() {
      input.setAttribute("aria-expanded", "false");
      cmdk.inert = true;
      previousFocus?.focus({preventScroll:true});
      cmdk.classList.remove("open");
      body.classList.remove("no-scroll");
    }

    function go(href) {
      closeCmdk();

      const [page, hash] = href.split("#");

      if (
        hash &&
        location.pathname.endsWith(page)
      ) {
        const target =
          document.getElementById(hash);

        if (target) {
          scrollTo({
            top:
              target.getBoundingClientRect()
                .top +
              scrollY -
              innerHeight * 0.06,
            behavior: "smooth",
          });

          return;
        }
      }

      location.href = href;
    }

    addEventListener("keydown", (e) => {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "k"
      ) {
        e.preventDefault();

        cmdk.classList.contains("open")
          ? closeCmdk()
          : openCmdk();

        return;
      }

      if (!cmdk.classList.contains("open")) return;
      if (e.key === "Tab") {
        e.preventDefault();
        input.focus();
        return;
      }

      if (e.key === "Escape") {
        closeCmdk();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();

        active = Math.min(
          items.length - 1,
          active + 1
        );

        paintActive();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();

        active = Math.max(0, active - 1);

        paintActive();
      } else if (
        e.key === "Enter" &&
        items[active]
      ) {
        e.preventDefault();
        go(items[active].href);
      }
    });

    input.addEventListener("input", () =>
      renderList(input.value)
    );

    list.addEventListener("click", (e) => {
      const item =
        e.target.closest(".cmdk-item");

      if (item) {
        go(item.dataset.href);
      }
    });

    cmdk.addEventListener("click", (e) => {
      if (e.target === cmdk) {
        closeCmdk();
      }
    });

    const isApple = /Mac|iPhone|iPad|iPod/i.test(navigator.userAgentData?.platform || navigator.platform || "");
    $$(".cmdk-btn").forEach((btn) => {
      const shortcut = $(".kbd", btn);
      if (shortcut) shortcut.textContent = isApple ? "⌘K" : "Ctrl K";
      btn.setAttribute("aria-keyshortcuts", isApple ? "Meta+K" : "Control+K");
      btn.addEventListener("click", openCmdk);
    });

    renderList("");
  }

  $$("[data-copy]").forEach((btn) => {
    const original = btn.innerHTML;

    btn.addEventListener("click", async () => {
      const value = btn.dataset.copy;

      try {
        await navigator.clipboard.writeText(
          value
        );
      } catch {
        const ta =
          document.createElement("textarea");

        ta.value = value;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }

      btn.classList.add("copied");

      btn.innerHTML =
        `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" width="13" height="13"><polyline points="20 6 9 17 4 12"/></svg> Copied!`;

      setTimeout(() => {
        btn.classList.remove("copied");
        btn.innerHTML = original;
      }, 1800);
    });
  });

  const form = $("#contactForm");
  const formMsg = $("#formMessage");

  let contactTurnstileWidgetId = null;
  let contactTurnstileToken = "";

  function showFormMessage(message, type) {
    if (!formMsg) return;

    formMsg.textContent = message;
    formMsg.classList.remove(
      "success",
      "error",
      "show"
    );

    void formMsg.offsetWidth;

    formMsg.classList.add(type, "show");
  }

  function resetContactTurnstile() {
    contactTurnstileToken = "";

    if (
      window.turnstile &&
      contactTurnstileWidgetId !== null
    ) {
      window.turnstile.reset(
        contactTurnstileWidgetId
      );
    }
  }

  function initContactTurnstile() {
    if (!form) return;

    const turnstileContainer =
      $("#contactTurnstile");

    if (
      !turnstileContainer ||
      !window.turnstile ||
      contactTurnstileWidgetId !== null
    ) {
      return;
    }

    window.turnstile.ready(() => {
      if (
        contactTurnstileWidgetId !== null
      ) {
        return;
      }

      contactTurnstileWidgetId =
        window.turnstile.render(
          "#contactTurnstile",
          {
            sitekey:
              "0x4AAAAAAFG1lBQF-LFqkKP0",

            action: "contact",
            appearance: "always",
            size: "flexible",

            callback: (token) => {
              contactTurnstileToken =
                token;
            },

            "expired-callback": () => {
              contactTurnstileToken = "";
            },

            "error-callback": () => {
              contactTurnstileToken = "";
            },
          }
        );
    });
  }

  if (form) {
    // Initialize even when an optimizer executes this script after window.load.
    initContactTurnstile();
    const turnstileLoader = document.querySelector('script[src*="challenges.cloudflare.com/turnstile/"]');
    turnstileLoader?.addEventListener("load", initContactTurnstile, { once: true });
    window.addEventListener("load", initContactTurnstile, { once: true });
    const turnstileRetry = setInterval(() => {
      if (contactTurnstileWidgetId !== null) {
        clearInterval(turnstileRetry);
        return;
      }
      initContactTurnstile();
    }, 500);
    setTimeout(() => clearInterval(turnstileRetry), 30000);

    form.addEventListener(
      "submit",
      async (e) => {
        e.preventDefault();

        if ($(".submit-btn", form).disabled) return;
        const fields = {
          name: $("#name"),
          email: $("#email"),
          subject: $("#subject"),
          message: $("#message"),
        };

        Object.values(fields).forEach(f => f.removeAttribute("aria-invalid"));
        Object.values(fields).forEach((f) =>
          f.closest(".field").classList.remove(
            "invalid"
          )
        );

        const data = {
          name: fields.name.value.trim(),
          email: fields.email.value.trim(),
          subject: fields.subject.value.trim(),
          message: fields.message.value.trim(),
        };

        const fail = (el, msg) => {
          el.setAttribute("aria-invalid", "true");
          el.closest(".field").classList.add(
            "invalid"
          );

          el.focus();

          showFormMessage(msg, "error");
        };

        if (!data.name) {
          return fail(
            fields.name,
            "Please tell me your name."
          );
        }

        if (!data.email) {
          return fail(
            fields.email,
            "Please add your email address."
          );
        }

        if (
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
            data.email
          )
        ) {
          return fail(
            fields.email,
            "Please enter a valid email address."
          );
        }

        if (!data.subject) {
          return fail(
            fields.subject,
            "Please add a subject line."
          );
        }

        if (!data.message) {
          return fail(
            fields.message,
            "Please write a short message."
          );
        }

        if (data.message.length < 10) {
          return fail(
            fields.message,
            "Message must be at least 10 characters long."
          );
        }

        const turnstileToken =
          contactTurnstileToken.trim();

        if (!turnstileToken) {
          showFormMessage(
            "Please complete the security verification and try again.",
            "error"
          );

          return;
        }

        const honeypot =
          form
            .querySelector(
              'input[name="website"]'
            )
            ?.value?.trim() || "";

        const submitBtn =
          $(".submit-btn", form);

        submitBtn.classList.add("loading");
        submitBtn.disabled = true;

        try {
          const response = await fetch(
            "https://contact-api.tanishqsingh.in/submit",
            {
              method: "POST",
              signal: AbortSignal.timeout?.(25000),

              headers: {
                "Content-Type":
                  "application/json",
                Accept:
                  "application/json",
              },

              body: JSON.stringify({
                name: data.name,
                email: data.email,
                subject: data.subject,
                message: data.message,
                website: honeypot,
                turnstileToken:
                  turnstileToken,
              }),
            }
          );

          let result = {};

          try {
            result = await response.json();
          } catch {
            throw new Error(
              "Invalid response from the server."
            );
          }

          if (
            !response.ok ||
            result.ok !== true
          ) {
            throw new Error(
              result.error ||
                "Unable to send your message."
            );
          }

          showFormMessage(
            "Message sent successfully! I'll get back to you soon. ✓",
            "success"
          );

          form.reset();
          window.gtag?.("event", "generate_lead", {form_name: "contact"});

          resetContactTurnstile();

          setTimeout(() => {
            formMsg.classList.remove("show");
          }, 6000);
        } catch (error) {
          console.error(
            "Contact form error:",
            error
          );

          resetContactTurnstile();

          showFormMessage(
            error instanceof Error &&
              error.message
              ? error.message
              : "Unable to send your message right now. Please try again later.",
            "error"
          );
        } finally {
          submitBtn.classList.remove("loading");
          submitBtn.disabled = false;
        }
      }
    );
  }

  const tlDescs = $$(".tl-desc");

  function renderTlDesc(el) {
    const mobile = innerWidth <= 820;
    const expanded =
      el.dataset.expanded === "1";

    const source =
      mobile && !expanded
        ? el.dataset.short
        : el.dataset.full;

    const items = (source || "")
      .split("|")
      .map((s) => s.trim())
      .filter(Boolean);

    el.innerHTML =
      `<ul>${items
        .map((s) => `<li>${s}</li>`)
        .join("")}</ul>`;

    const btn =
      el.parentElement.querySelector(
        ".tl-more"
      );

    if (btn) {
      btn.style.display = mobile
        ? "inline-flex"
        : "none";

      const label =
        btn.querySelector(
          ".tl-more-label"
        );

      if (label) {
        label.textContent = expanded
          ? "Show less"
          : "Read full story";
      }

      btn.classList.toggle(
        "open",
        expanded
      );
      btn.setAttribute("aria-expanded", String(expanded));
    }
  }

  tlDescs.forEach(renderTlDesc);

  $$(".tl-more").forEach((btn) => {
    btn.addEventListener("click", () => {
      const desc =
        btn.parentElement.querySelector(
          ".tl-desc"
        );

      if (!desc) return;

      desc.dataset.expanded =
        desc.dataset.expanded === "1"
          ? "0"
          : "1";

      renderTlDesc(desc);
    });
  });

  let tlResizeTimer = null;

  addEventListener("resize", () => {
    clearTimeout(tlResizeTimer);

    tlResizeTimer = setTimeout(
      () => tlDescs.forEach(renderTlDesc),
      160
    );
  });

  const yearEl = $("#year");

  if (yearEl) {
    yearEl.textContent =
      new Date().getFullYear();
  }

  addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;

    closeDrawer();

    $$(".nav-drop.open").forEach((d) => {
      d.classList.remove("open");
      d.querySelector(".drop-toggle")?.setAttribute("aria-expanded", "false");
    });
  });
})();