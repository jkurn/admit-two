// Shared pieces: palette, ticket drawing, tilt, voice capsule. Plain browser JS, no build step.
(function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var PALETTE = {
    sage: "#a9b99b",
    grey: "#cdd0d3",
    purple: "#bbaad8",
    pink: "#ecbfc4",
    beige: "#dccdb2",
  };
  var MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  var W = 420, H = 200, PERF = 350;

  function mix(hex, amount) {
    // Mix a hex color with white. amount is how much of the color to keep (0 to 1).
    var n = parseInt(hex.slice(1), 16);
    var rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (c) {
      return Math.round(c * amount + 255 * (1 - amount));
    });
    return "rgb(" + rgb.join(",") + ")";
  }
  function pageBg(color) { return mix(PALETTE[color] || PALETTE.sage, 0.24); }
  function darker(hex, k) {
    var n = parseInt(hex.slice(1), 16);
    var rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (c) { return Math.round(c * k); });
    return "rgb(" + rgb.join(",") + ")";
  }

  function fmtDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    if (!m) return "";
    return MONTHS[+m[2] - 1] + " " + +m[3] + ", " + m[1];
  }
  function fmtTime(hhmm) {
    var m = /^(\d{2}):(\d{2})$/.exec(hhmm || "");
    if (!m) return "";
    var h = +m[1];
    return (h % 12 || 12) + ":" + m[2] + " " + (h < 12 ? "AM" : "PM");
  }

  // A rectangle outline with half-circle bites along every edge, drawn clockwise.
  function scallopRect(w, h, step) {
    var x = 0, y = 0, i, n, s, d = "M0 0";
    function arc(px, py, size) { return " A" + size / 2 + " " + size / 2 + " 0 0 0 " + px.toFixed(2) + " " + py.toFixed(2); }
    n = Math.round(w / step); s = w / n;
    for (i = 0; i < n; i++) { x += s; d += arc(x, y, s); }
    n = Math.round(h / step); s = h / n;
    for (i = 0; i < n; i++) { y += s; d += arc(x, y, s); }
    n = Math.round(w / step); s = w / n;
    for (i = 0; i < n; i++) { x -= s; d += arc(x, y, s); }
    n = Math.round(h / step); s = h / n;
    for (i = 0; i < n; i++) { y -= s; d += arc(x, y, s); }
    return d + "Z";
  }

  // The three ticket shapes, all in a 420 x 200 box.
  var SHAPES = {
    1: function () { return scallopRect(W, H, 16); },
    2: function () {
      var r = 16, b = 9;
      return "M" + r + " 0 H" + (PERF - b) + " A" + b + " " + b + " 0 0 0 " + (PERF + b) + " 0 H" + (W - r) +
        " A" + r + " " + r + " 0 0 1 " + W + " " + r + " V" + (H - r) +
        " A" + r + " " + r + " 0 0 1 " + (W - r) + " " + H + " H" + (PERF + b) +
        " A" + b + " " + b + " 0 0 0 " + (PERF - b) + " " + H + " H" + r +
        " A" + r + " " + r + " 0 0 1 0 " + (H - r) + " V" + r + " A" + r + " " + r + " 0 0 1 " + r + " 0Z";
    },
    3: function () {
      var c = 18, b = 10, my = H / 2, pb = 6;
      return "M" + c + " 0 H" + (PERF - pb) + " A" + pb + " " + pb + " 0 0 0 " + (PERF + pb) + " 0 H" + (W - c) +
        " L" + W + " " + c + " V" + (my - b) + " A" + b + " " + b + " 0 0 0 " + W + " " + (my + b) + " V" + (H - c) +
        " L" + (W - c) + " " + H + " H" + (PERF + pb) + " A" + pb + " " + pb + " 0 0 0 " + (PERF - pb) + " " + H +
        " H" + c + " L0 " + (H - c) + " V" + (my + b) + " A" + b + " " + b + " 0 0 0 0 " + (my - b) +
        " V" + c + "Z";
    },
  };

  function svgEl(name, attrs) {
    var el = document.createElementNS(NS, name);
    for (var k in attrs) el.setAttribute(k, attrs[k]);
    return el;
  }
  function htmlEl(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }

  function drawTicketSvg(shape) {
    var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, class: "t-svg", "aria-hidden": "true" });
    svg.appendChild(svgEl("path", { class: "t-body", d: (SHAPES[shape] || SHAPES[1])() }));
    svg.appendChild(svgEl("rect", { x: 8, y: 8, width: W - 16, height: H - 16, rx: shape === 2 ? 10 : 2, class: "t-line" }));
    svg.appendChild(svgEl("line", { x1: 50, y1: 8, x2: 50, y2: H - 8, class: "t-line" }));
    for (var y = 16; y < H - 10; y += 10) svg.appendChild(svgEl("circle", { cx: PERF, cy: y, r: 2.1, class: "t-hole" }));
    return svg;
  }

  function waveBars(container, peaks, n, cls) {
    container.textContent = "";
    for (var i = 0; i < n; i++) {
      var p = peaks && peaks.length ? peaks[Math.floor((i * peaks.length) / n)] : 20 + ((i * 37) % 60);
      var bar = htmlEl("i", cls || "");
      var v = Math.max(14, Math.min(100, p));
      bar.style.setProperty("--h", v + "%");
      bar.style.setProperty("--n", v);
      container.appendChild(bar);
    }
  }

  // Build a ticket element. update(data) redraws it. Returns { el, update, audioBtn }.
  function createTicket(opts) {
    opts = opts || {};
    var root = htmlEl("div", "ticket-wrap");
    var behind = htmlEl("div", "ticket-behind");
    var ticket = htmlEl("div", "ticket");
    var svgHost = htmlEl("div", "t-svg-host");
    var left = htmlEl("div", "t-admit", "ADMIT TWO");
    var body = htmlEl("div", "t-body-text");
    var lab1 = htmlEl("div", "t-label", "YOU\u2019RE INVITED TO");
    var title = htmlEl("div", "t-title");
    var by = htmlEl("div", "t-by");
    var grid = htmlEl("div", "t-grid");
    var dCell = htmlEl("div"), tCell = htmlEl("div");
    var dLab = htmlEl("div", "t-label", "DATE"), dVal = htmlEl("div", "t-val");
    var tLab = htmlEl("div", "t-label", "TIME"), tVal = htmlEl("div", "t-val");
    var rule = htmlEl("div", "t-rule");
    var nLab = htmlEl("div", "t-label", "NOTE"), nVal = htmlEl("div", "t-note");
    dCell.append(dLab, dVal); tCell.append(tLab, tVal); grid.append(dCell, tCell);
    body.append(lab1, title, by, grid, rule, nLab, nVal);
    var stub = htmlEl("div", "t-stub");
    var wave = htmlEl("div", "t-wave");
    var play = htmlEl("button", "t-play");
    play.type = "button";
    play.setAttribute("aria-label", "Play voice message");
    play.disabled = true;
    stub.append(wave, play);
    ticket.append(svgHost, left, body, stub);
    root.append(behind, ticket);
    var current = {};
    function update(data) {
      data = data || {};
      var shape = data.shape || 1;
      if (current.shape !== shape) {
        svgHost.textContent = "";
        svgHost.appendChild(drawTicketSvg(shape));
        behind.textContent = "";
        behind.appendChild(drawTicketSvg(shape));
        current.shape = shape;
      }
      var hex = PALETTE[data.color] || PALETTE.sage;
      root.style.setProperty("--ticket", hex);
      root.style.setProperty("--ticket-dark", darker(hex, 0.86));
      title.textContent = data.title || "Your event title";
      title.classList.toggle("is-empty", !data.title);
      by.textContent = data.name ? "By " + data.name : "";
      dVal.textContent = fmtDate(data.date) || "\u2014";
      tVal.textContent = fmtTime(data.time) || "\u2014";
      nVal.textContent = data.note || "A little note goes here";
      nVal.classList.toggle("is-empty", !data.note);
      waveBars(wave, data.peaks, 22, "");
      stub.classList.toggle("has-audio", !!data.audio);
      play.disabled = !data.audio;
    }
    update(opts.data);
    return { el: root, update: update, playBtn: play, wave: wave };
  }

  // Tilt with the mouse or the phone's tilt. target is the element that rotates.
  function enableTilt(target, area) {
    var tx = 0, ty = 0, cx = 0, cy = 0, raf = null, MAX = 11;
    function loop() {
      cx += (tx - cx) * 0.12; cy += (ty - cy) * 0.12;
      target.style.transform = "rotateX(" + cy.toFixed(2) + "deg) rotateY(" + cx.toFixed(2) + "deg)";
      raf = (Math.abs(tx - cx) > 0.02 || Math.abs(ty - cy) > 0.02) ? requestAnimationFrame(loop) : null;
    }
    function set(nx, ny) {
      tx = Math.max(-1, Math.min(1, nx)) * MAX;
      ty = -Math.max(-1, Math.min(1, ny)) * MAX;
      if (!raf) raf = requestAnimationFrame(loop);
    }
    window.addEventListener("mousemove", function (e) {
      set((e.clientX / window.innerWidth - 0.5) * 2, (e.clientY / window.innerHeight - 0.5) * 2);
    });
    function onOrient(e) {
      if (e.gamma == null) return;
      set(e.gamma / 30, (e.beta - 45) / 30);
    }
    function listen() { window.addEventListener("deviceorientation", onOrient); }
    if (typeof DeviceOrientationEvent !== "undefined") {
      listen(); // Android and desktop Chrome send events without asking
      if (typeof DeviceOrientationEvent.requestPermission === "function") {
        // iPhones ask for permission, and only after a tap.
        window.addEventListener("touchend", function ask() {
          window.removeEventListener("touchend", ask);
          DeviceOrientationEvent.requestPermission().catch(function () {});
        });
      }
    }
    return { set: set };
  }

  function fmtClock(sec) {
    sec = Math.max(0, Math.round(sec));
    return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
  }

  // The capsule player: play button, waveform, clock. Returns { el, setSource }.
  function createCapsule() {
    var root = htmlEl("div", "capsule");
    var host = htmlEl("div", "capsule-svg");
    var btn = htmlEl("button", "cap-play");
    btn.type = "button";
    btn.setAttribute("aria-label", "Play voice message");
    var wave = htmlEl("div", "cap-wave");
    var clock = htmlEl("span", "cap-clock", "0:00");
    var svg = svgEl("svg", { viewBox: "0 0 280 48", class: "t-svg", preserveAspectRatio: "none", "aria-hidden": "true" });
    svg.appendChild(svgEl("path", { class: "t-body", d: scallopRect(280, 48, 10) }));
    host.appendChild(svg);
    root.append(host, btn, wave, clock);
    var audio = new Audio();
    audio.preload = "metadata";
    var total = 0, peaks = [];
    function bars() { return wave.children; }
    function paint(frac) {
      var b = bars(), on = Math.round(frac * b.length);
      for (var i = 0; i < b.length; i++) b[i].classList.toggle("on", i < on);
    }
    function setSource(src, seconds, pk) {
      total = seconds || 0; peaks = pk || [];
      audio.src = src;
      waveBars(wave, peaks, 36, "");
      paint(0);
      clock.textContent = fmtClock(total);
      root.classList.remove("playing");
    }
    btn.addEventListener("click", function () {
      if (audio.paused) audio.play(); else audio.pause();
    });
    audio.addEventListener("play", function () { root.classList.add("playing"); btn.setAttribute("aria-label", "Pause"); });
    audio.addEventListener("pause", function () { root.classList.remove("playing"); btn.setAttribute("aria-label", "Play voice message"); });
    audio.addEventListener("ended", function () { root.classList.remove("playing"); paint(0); clock.textContent = fmtClock(total); });
    audio.addEventListener("timeupdate", function () {
      var d = total || (isFinite(audio.duration) ? audio.duration : 0);
      if (d) { paint(Math.min(1, audio.currentTime / d)); clock.textContent = fmtClock(audio.currentTime); }
    });
    wave.addEventListener("click", function (e) {
      var d = total || (isFinite(audio.duration) ? audio.duration : 0);
      if (!d) return;
      var r = wave.getBoundingClientRect();
      audio.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * d;
    });
    return { el: root, setSource: setSource, audio: audio, btn: btn };
  }

  window.AdmitTwo = {
    PALETTE: PALETTE, pageBg: pageBg, fmtDate: fmtDate, fmtTime: fmtTime, fmtClock: fmtClock,
    createTicket: createTicket, enableTilt: enableTilt, createCapsule: createCapsule,
    setPage: function (color) { document.body.style.setProperty("--bg", pageBg(color)); },
    htmlEl: htmlEl,
  };
})();
