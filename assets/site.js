/* The Drape Room — site script (no dependencies) */
(function () {
  "use strict";

  var CONTACT_EMAIL = "events@thedraperoom.ca"; // also update in index.html + api/inquiry.js

  var FABRICS = [
    { id: "creme", name: "Crème", no: "No. 01", hex: "#E9DFCB" },
    { id: "blanc", name: "Blanc", no: "No. 02", hex: "#F8F6F1" },
    { id: "noir",  name: "Noir",  no: "No. 03", hex: "#2A2725" },
    { id: "rouge", name: "Rouge", no: "No. 04", hex: "#470817" },
    { id: "taupe", name: "Taupe", no: "No. 05", hex: "#9A8E82" },
    { id: "ciel",  name: "Ciel",  no: "No. 06", hex: "#A9C4DC" }
  ];
  var FINISHES = { velvet: "Velvet", satin: "Satin", matte: "Matte" };
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var state = { picked: "rouge", inside: false, hovered: null, finish: "velvet", tour: !reduceMotion };
  var scene = null;

  function $(sel) { return document.querySelector(sel); }
  function $all(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function byId(id) { for (var i = 0; i < FABRICS.length; i++) if (FABRICS[i].id === id) return FABRICS[i]; return FABRICS[0]; }

  /* Top menu (dropdown) */
  (function () {
    var btn = document.querySelector("[data-menu-btn]");
    var list = document.querySelector("[data-menu-list]");
    if (!btn || !list) return;
    function setOpen(open) {
      btn.setAttribute("aria-expanded", String(open));
      list.hidden = !open;
    }
    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      var open = btn.getAttribute("aria-expanded") !== "true";
      setOpen(open);
      if (open) { var first = list.querySelector("a"); if (first) first.focus(); }
    });
    list.addEventListener("click", function (e) { if (e.target.closest("a")) setOpen(false); });
    document.addEventListener("click", function (e) { if (!e.target.closest("[data-menu]")) setOpen(false); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && btn.getAttribute("aria-expanded") === "true") { setOpen(false); btn.focus(); }
    });
  })();

  /* Year + dateline */
  $all("[data-year]").forEach(function (el) { el.textContent = String(new Date().getFullYear()); });
  var today = $("[data-today]");
  if (today) {
    try { today.textContent = new Date().toLocaleDateString("en-CA", { weekday: "long", month: "long", day: "numeric", year: "numeric" }); } catch (e) {}
  }

  /* Fabric index (sidebar) */
  var index = $("[data-fabric-index]");
  if (index) {
    FABRICS.forEach(function (f) {
      var li = document.createElement("li");
      li.innerHTML = '<span class="chip" style="--c:' + f.hex + '"></span><span class="name">' + f.name + '</span><span class="no">' + f.no + "</span>";
      index.appendChild(li);
    });
  }

  /* Swatch buttons under the tour */
  var swatchButtons = [];
  var leaveTimer = null;
  $all("[data-swatch-row]").forEach(function (row) {
    FABRICS.forEach(function (f) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "swatch-btn";
      b.setAttribute("aria-label", "Show the room in " + f.name);
      b.setAttribute("aria-pressed", String(f.id === state.picked));
      b.style.setProperty("--c", f.hex);
      b.innerHTML = "<span></span>";
      b.addEventListener("click", function () { clearTimeout(leaveTimer); state.picked = f.id; state.hovered = null; render(); });
      b.addEventListener("mouseenter", function () { clearTimeout(leaveTimer); state.hovered = f.id; render(); });
      b.addEventListener("focus", function () { clearTimeout(leaveTimer); state.hovered = f.id; render(); });
      ["mouseleave", "blur"].forEach(function (ev) {
        b.addEventListener(ev, function () { clearTimeout(leaveTimer); leaveTimer = setTimeout(function () { state.hovered = null; render(); }, 140); });
      });
      b._id = f.id;
      row.appendChild(b);
      swatchButtons.push(b);
    });
  });

  /* Photo preview: recolour the drapes in the styled photo */
  var photo = null;
  (function () {
    var img = $("[data-photo-img]"), canvas = $("[data-photo-canvas]");
    if (!img || !canvas || !canvas.getContext) return;
    var ORIGINAL = "rouge";     // the photo is already shown in Rouge velvet
    var TM = 0.1843;            // median drape brightness in the photo
    var ctx = canvas.getContext("2d");
    var W = canvas.width, H = canvas.height;
    var orig, idx, tArr, aArr, rArr, cache = {}, current = null, wanted = null;

    function load(src) {
      return new Promise(function (res, rej) { var i = new Image(); i.decoding = "async"; i.onload = function () { res(i); }; i.onerror = rej; i.src = src; });
    }
    function px(image) {
      var c = document.createElement("canvas"); c.width = W; c.height = H;
      var x = c.getContext("2d"); x.drawImage(image, 0, 0, W, H);
      return x.getImageData(0, 0, W, H);
    }
    function hexRgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16) / 255; }); }

    function build(hex) {
      var out = new ImageData(new Uint8ClampedArray(orig.data), W, H);
      var d = out.data, c = hexRgb(hex);
      var L = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
      var lift = 0.15 + 0.45 * L;
      var sheen = [c[0] * 0.5 + 0.5, c[1] * 0.5 + 0.5, c[2] * 0.5 + 0.5];
      for (var n = 0; n < idx.length; n++) {
        var p = idx[n], o = p * 4, t = tArr[n], a = aArr[n], ra = rArr[n] * 0.8;
        var lo = Math.min(t / TM, 1);
        var lo2 = lift + (1 - lift) * Math.pow(lo, 1.15);
        var e = 1 + 1.2 * (1 - lo);
        var hi = Math.pow(Math.max(0, Math.min((t - TM) / (1 - TM), 1)), 0.9);
        for (var k = 0; k < 3; k++) {
          var v = Math.pow(c[k], e) * lo2;
          v = v * (1 - 0.6 * hi) + sheen[k] * 0.6 * hi;
          var base = d[o + k] / 255;
          var r = base * (1 - a) + v * a;
          r = r * (1 - ra) + v * 0.55 * ra;
          d[o + k] = r * 255;
        }
      }
      return out;
    }

    function show(f) {
      wanted = f;
      if (!orig) return;
      if (current === f.id) return;
      current = f.id;
      if (f.id === ORIGINAL) { canvas.hidden = true; return; }
      if (!cache[f.id]) cache[f.id] = build(f.hex);
      ctx.putImageData(cache[f.id], 0, 0);
      canvas.hidden = false;
    }

    photo = { set: show };

    Promise.all([img.complete && img.naturalWidth ? Promise.resolve(img) : load(img.currentSrc || img.src), load("/assets/img/drape-room-velvet-mask.png")])
      .then(function (res) {
        orig = px(res[0]);
        var m = px(res[1]).data, list = [], ts = [], as = [], rs = [];
        for (var p = 0; p < W * H; p++) {
          var a = m[p * 4], r = m[p * 4 + 1];
          if (a || r) { list.push(p); ts.push(orig.data[p * 4] / 255); as.push(a / 255); rs.push(r / 255); }
        }
        idx = new Uint32Array(list); tArr = new Float32Array(ts); aArr = new Float32Array(as); rArr = new Float32Array(rs);
        if (wanted) { var w = wanted; wanted = null; show(w); }
      })
      .catch(function () { photo = null; });
  })();

  /* Finish buttons */
  $all("[data-finish]").forEach(function (b) {
    b.addEventListener("click", function () { state.finish = b.getAttribute("data-finish"); render(); });
  });

  /* Tour toggle */
  var insideBtn = $("[data-inside-toggle]");
  if (insideBtn) insideBtn.addEventListener("click", function () {
    state.inside = !state.inside; state.tour = false;
    if (scene) { scene.setAuto(false); scene.setInside && scene.setInside(state.inside); }
    render();
  });
  var tourBtn = $("[data-tour-toggle]");
  if (tourBtn) tourBtn.addEventListener("click", function () { state.tour = !state.tour; if (scene) scene.setAuto(state.tour); render(); });

  var paletteField = $("[data-palette-field]");

  function render() {
    var shown = byId(state.hovered || state.picked);
    var picked = byId(state.picked);
    $all("[data-shown-name]").forEach(function (el) { el.textContent = shown.name; });
    $all("[data-finish-name]").forEach(function (el) { el.textContent = FINISHES[state.finish]; });
    swatchButtons.forEach(function (b) {
      b.setAttribute("aria-pressed", String(b._id === state.picked));
      b.classList.toggle("is-shown", b._id === shown.id);
    });
    $all("[data-finish]").forEach(function (b) {
      var on = b.getAttribute("data-finish") === state.finish;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-pressed", String(on));
    });
    if (insideBtn) {
      insideBtn.textContent = state.inside ? "Step outside" : "Step inside";
      insideBtn.classList.toggle("is-on", state.inside);
      insideBtn.setAttribute("aria-pressed", String(state.inside));
    }
    if (tourBtn) {
      tourBtn.textContent = state.tour ? "Pause tour" : "Auto tour";
      tourBtn.classList.toggle("is-on", state.tour);
      tourBtn.setAttribute("aria-pressed", String(state.tour));
    }
    if (canvas) canvas.setAttribute("aria-label", "3D model of a draped room with a corner entrance and a photo booth inside, shown in " + shown.name + " " + FINISHES[state.finish].toLowerCase());
    if (paletteField) paletteField.placeholder = "e.g. " + picked.name + ", " + FINISHES[state.finish];
    if (scene) { scene.setFabric(shown.hex); scene.setFinish(state.finish); scene.wake && scene.wake(); }
    if (photo) photo.set(shown);
  }

  /* 3D scene: start when the canvas is near the viewport */
  var canvas = $("[data-tour-canvas]");
  function startScene() {
    if (scene || !canvas || typeof window.DrapeScene !== "function") return;
    try {
      var bgParam = (location.search.match(/[?&]bg=([a-z]+)/) || [])[1];
      scene = window.DrapeScene(canvas, function () { state.tour = false; render(); }, { backdrop: bgParam || canvas.getAttribute("data-backdrop") || "void", still: reduceMotion });
    } catch (e) { scene = null; }
    if (!scene) {
      var fb = $("[data-tour-fallback]");
      if (fb) fb.hidden = false;
      canvas.hidden = true;
      if (tourBtn) tourBtn.hidden = true;
      return;
    }
    scene.setAuto(state.tour);
    render();
  }
  if (canvas) {
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) { io.disconnect(); startScene(); }
      }, { rootMargin: "300px" });
      io.observe(canvas);
    } else {
      startScene();
    }
    document.addEventListener("visibilitychange", function () { if (!document.hidden && scene && scene.wake) scene.wake(); });
  }

  render();

  /* Carry the chosen colour + finish into the form if it's still empty */
  $all('a[href="#coupon"]').forEach(function (a) {
    a.addEventListener("click", function () {
      if (paletteField && !paletteField.value && (state.picked !== "creme" || state.finish !== "velvet")) {
        paletteField.value = byId(state.picked).name + ", " + FINISHES[state.finish];
      }
    });
  });

  /* Enquiry form */
  var form = $("[data-enquiry-form]");
  if (!form) return;
  var status = form.querySelector("[data-form-status]");

  /* Spam protection: a signed token fetched on page load, plus a count of real
     key presses / taps inside the form (see api/_guard.js). */
  var formToken = "", tokenAt = 0, interactions = 0;
  function loadToken() {
    fetch("/api/form-token", { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (j) { if (j && j.token) { formToken = j.token; tokenAt = Date.now(); } })
      .catch(function () {});
  }
  loadToken();
  ["keydown", "pointerdown", "input"].forEach(function (ev) {
    form.addEventListener(ev, function (e) { if (e.isTrusted) interactions++; }, true);
  });
  setInterval(function () { if (Date.now() - tokenAt > 10 * 60 * 60 * 1000) loadToken(); }, 30 * 60 * 1000);
  var dateInput = form.querySelector('input[type="date"]');
  if (dateInput) { try { dateInput.min = new Date().toISOString().slice(0, 10); } catch (e) {} }
  var submit = form.querySelector("[data-submit]");

  function setStatus(msg, kind) {
    status.textContent = msg;
    status.className = "form-status" + (kind ? " is-" + kind : "");
  }

  // Ask who referred them when they pick a referral source.
  var sourceSel = form.querySelector("[data-source]");
  var refField = form.querySelector("[data-referrer-field]");
  if (sourceSel && refField) {
    var syncReferrer = function () {
      var opt = sourceSel.options[sourceSel.selectedIndex];
      var show = !!(opt && opt.hasAttribute("data-ask-who"));
      refField.hidden = !show;
      if (!show) refField.querySelector("input").value = "";
    };
    sourceSel.addEventListener("change", syncReferrer);
    form.addEventListener("reset", function () { setTimeout(syncReferrer, 0); });
  }

  function validate() {
    var ok = true;
    form.querySelectorAll("[required]").forEach(function (el) {
      var field = el.closest(".field");
      var v = el.value.trim();
      var valid = v !== "" &&
        (el.type !== "email" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) &&
        (el.type !== "tel" || v.replace(/\D/g, "").length >= 10);
      if (field) field.classList.toggle("has-error", !valid);
      el.setAttribute("aria-invalid", String(!valid));
      if (!valid && ok) { el.focus(); ok = false; }
    });
    return ok;
  }

  function mailtoFallback(data) {
    var lines = [
      "Name: " + data.name,
      "Email: " + data.email,
      "Mobile: " + (data.phone || "-"),
      "OK to text: " + (data.smsConsent ? "Yes" : "No"),
      "Event date: " + data.date,
      "Event type: " + data.eventType,
      "Package: " + data["package"],
      "Hours: " + (data.hours || "-"),
      "Budget: " + (data.budget || "-"),
      "Heard about us: " + (data.source || "-") + (data.referrer ? " (" + data.referrer + ")" : ""),
      "Venue: " + (data.venue || "-"),
      "Guests: " + (data.guests || "-"),
      "Colours: " + (data.palette || "-"),
      "",
      data.message || ""
    ];
    window.location.href = "mailto:" + CONTACT_EMAIL +
      "?subject=" + encodeURIComponent("Drape Room enquiry: " + data.eventType + " on " + data.date) +
      "&body=" + encodeURIComponent(lines.join("\n"));
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!validate()) {
      var phoneEl = form.querySelector('[type="tel"]');
      var phoneBad = phoneEl && phoneEl.getAttribute("aria-invalid") === "true";
      var phoneMsg = !phoneBad ? "" : (phoneEl.value.trim() ? " Your mobile needs all 10 digits." : " A mobile number is required.");
      setStatus("Please fill in the highlighted fields." + phoneMsg, "error");
      return;
    }

    var data = {};
    new FormData(form).forEach(function (v, k) { data[k] = String(v).trim(); });
    if (!data.palette) data.palette = byId(state.picked).name + ", " + FINISHES[state.finish] + " (from the tour)";
    var payload = Object.assign({}, data, { t: formToken, i: interactions });

    submit.disabled = true;
    setStatus("Sending…");

    fetch("/api/inquiry", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
      .then(function (res) { return res.json().catch(function () { return {}; }).then(function (body) { return { res: res, body: body }; }); })
      .then(function (r) {
        if (r.res.ok) {
          form.reset();
          setStatus("Thank you. Your enquiry is in, and we'll be in touch shortly.", "success");
        } else if (r.body && r.body.fallback) {
          setStatus("Opening your email app so you can send this directly…");
          mailtoFallback(data);
        } else {
          setStatus((r.body && r.body.error) || "Something went wrong. Please email us at " + CONTACT_EMAIL + ".", "error");
        }
      })
      .catch(function () {
        setStatus("Opening your email app so you can send this directly…");
        mailtoFallback(data);
      })
      .finally(function () { submit.disabled = false; });
  });
})();
