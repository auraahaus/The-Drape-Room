/* The Drape Room — site script (no dependencies) */
(function () {
  "use strict";

  var CONTACT_EMAIL = "hq@auraahaus.ca"; // also update in index.html + api/inquiry.js

  /* Year */
  document.querySelectorAll("[data-year]").forEach(function (el) {
    el.textContent = String(new Date().getFullYear());
  });

  /* Header border on scroll */
  var header = document.querySelector("[data-header]");
  function onScroll() { if (header) header.classList.toggle("is-scrolled", window.scrollY > 8); }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* Mobile nav */
  var toggle = document.querySelector("[data-nav-toggle]");
  var nav = document.querySelector("[data-nav]");
  if (toggle && nav) {
    function setOpen(open) {
      toggle.setAttribute("aria-expanded", String(open));
      nav.classList.toggle("is-open", open);
    }
    toggle.addEventListener("click", function () {
      setOpen(toggle.getAttribute("aria-expanded") !== "true");
    });
    nav.querySelectorAll("a").forEach(function (a) { a.addEventListener("click", function () { setOpen(false); }); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") setOpen(false); });
  }

  /* Palette studio: recolour the stage */
  var stage = document.querySelector("[data-stage]");
  var nameEl = document.querySelector("[data-palette-name]");
  var group = document.querySelector("[data-swatches]");
  var paletteField = document.querySelector("[data-palette-field]");
  var customInput = document.querySelector("[data-custom-color]");
  var customLabel = customInput ? customInput.closest(".swatch-custom") : null;
  var lastChosen = "";

  function applyColour(hex, name) {
    if (stage) stage.style.setProperty("--drape", hex);
    if (nameEl) nameEl.textContent = name;
    lastChosen = name;
  }

  if (group) {
    var radios = Array.prototype.slice.call(group.querySelectorAll('[role="radio"]'));
    function select(btn, focus) {
      radios.forEach(function (r) {
        var on = r === btn;
        r.setAttribute("aria-checked", String(on));
        r.tabIndex = on ? 0 : -1;
      });
      if (customLabel) customLabel.classList.remove("is-active");
      applyColour(btn.dataset.color, btn.dataset.name);
      if (focus) btn.focus();
    }
    radios.forEach(function (r, i) {
      r.tabIndex = r.getAttribute("aria-checked") === "true" ? 0 : -1;
      r.addEventListener("click", function () { select(r, false); });
      r.addEventListener("keydown", function (e) {
        var next = null;
        if (e.key === "ArrowRight" || e.key === "ArrowDown") next = radios[(i + 1) % radios.length];
        if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = radios[(i - 1 + radios.length) % radios.length];
        if (next) { e.preventDefault(); select(next, true); }
      });
    });
  }

  if (customInput && customLabel) {
    customInput.addEventListener("input", function () {
      var hex = customInput.value;
      customLabel.style.setProperty("--sw", hex);
      customLabel.classList.add("is-active");
      if (group) group.querySelectorAll('[role="radio"]').forEach(function (r) { r.setAttribute("aria-checked", "false"); });
      applyColour(hex, "your colour (" + hex.toUpperCase() + ")");
    });
  }

  /* Carry the previewed colour into the enquiry form if it's still empty */
  document.querySelectorAll('a[href="#enquire"]').forEach(function (a) {
    a.addEventListener("click", function () {
      if (paletteField && !paletteField.value && lastChosen) paletteField.value = lastChosen;
    });
  });

  /* Enquiry form */
  var form = document.querySelector("[data-enquiry-form]");
  if (!form) return;
  var status = form.querySelector("[data-form-status]");
  var submit = form.querySelector("[data-submit]");

  function setStatus(msg, kind) {
    status.textContent = msg;
    status.className = "form-status" + (kind ? " is-" + kind : "");
  }

  function validate() {
    var ok = true;
    form.querySelectorAll("[required]").forEach(function (el) {
      var field = el.closest(".field");
      var valid = el.value.trim() !== "" && (el.type !== "email" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el.value.trim()));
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
      "Phone: " + (data.phone || "-"),
      "Event date: " + data.date,
      "Event type: " + data.eventType,
      "Room size: " + data.roomSize,
      "Venue: " + (data.venue || "-"),
      "Guests: " + (data.guests || "-"),
      "Palette: " + (data.palette || "-"),
      "",
      data.message || ""
    ];
    var href = "mailto:" + CONTACT_EMAIL +
      "?subject=" + encodeURIComponent("Drape Room enquiry: " + data.eventType + " on " + data.date) +
      "&body=" + encodeURIComponent(lines.join("\n"));
    window.location.href = href;
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!validate()) { setStatus("Please fill in the highlighted fields.", "error"); return; }

    var data = {};
    new FormData(form).forEach(function (v, k) { data[k] = String(v).trim(); });

    submit.disabled = true;
    setStatus("Sending…");

    fetch("/api/inquiry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    })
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
