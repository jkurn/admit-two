(function () {
  var A = window.AdmitTwo, $ = function (id) { return document.getElementById(id); };
  var C = window.AdmitCodec, MAXSEC = C.LIMITS.audioSeconds, MAXBYTES = C.LIMITS.audioMaxBytes;
  var state = { color: "sage", shape: 1, title: "", date: "", time: "19:00", note: "", name: "", audio: null };

  var ticket = A.createTicket({ data: state, small: true });
  ticket.el.classList.add("small");
  $("tilt").appendChild(ticket.el);
  A.enableTilt($("tilt"));
  function paint() { ticket.update(state); A.setPage(state.color); }

  // Colors and types
  function radio(host, items, key, make) {
    items.forEach(function (it) {
      var b = A.htmlEl("button", make.cls);
      b.type = "button"; b.setAttribute("role", "radio");
      make.fill(b, it);
      b.addEventListener("click", function () {
        state[key] = it; sync(); paint();
      });
      host.appendChild(b);
    });
    function sync() { Array.prototype.forEach.call(host.children, function (b, i) { b.setAttribute("aria-checked", items[i] === state[key]); }); }
    sync();
  }
  radio($("swatches"), Object.keys(A.PALETTE), "color", { cls: "sw", fill: function (b, c) { b.style.setProperty("--c", A.PALETTE[c]); b.setAttribute("aria-label", c); } });
  radio($("types"), [1, 2, 3], "shape", { cls: "ty", fill: function (b, n) { b.textContent = n; b.dataset.shape = n; b.setAttribute("aria-label", "Ticket type " + n); } });

  // Time options, every half hour
  var sel = $("time");
  for (var m = 0; m < 48; m++) {
    var v = String(Math.floor(m / 2)).padStart(2, "0") + ":" + (m % 2 ? "30" : "00");
    var o = document.createElement("option"); o.value = v; o.textContent = A.fmtTime(v); sel.appendChild(o);
  }
  sel.value = state.time;

  // Fields and counters
  [["title", 30], ["note", 34], ["name", 20]].forEach(function (f) {
    var el = $(f[0]), c = $("c-" + f[0]);
    function on() { state[f[0]] = el.value; c.textContent = el.value.length + "/" + f[1]; c.classList.toggle("full", el.value.length >= f[1]); paint(); }
    el.addEventListener("input", on); on();
  });
  $("date").addEventListener("input", function () { state.date = this.value; paint(); });
  sel.addEventListener("change", function () { state.time = this.value; paint(); });
  paint();

  // Voice note
  var rec = $("rec"), mr = null, chunks = [], stream = null, startedAt = 0, timer = null, analyser = null, ctx = null, raf = null;
  var capsule = A.createCapsule();
  function pickType() {
    var list = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/webm", "audio/mp4"];
    for (var i = 0; i < list.length; i++) if (window.MediaRecorder && MediaRecorder.isTypeSupported(list[i])) return list[i];
    return "";
  }
  function micIcon() {
    var s = '<svg class="mic" viewBox="0 0 24 24" fill="none" stroke="#e5383b" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="12" rx="3" fill="#e5383b"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
    return s;
  }
  function showIdle(msg) {
    rec.textContent = "";
    var b = A.htmlEl("button", "rec-btn"); b.type = "button"; b.id = "start";
    b.innerHTML = micIcon() + "<span>Start recording</span>";
    b.addEventListener("click", start);
    rec.appendChild(b);
    if (msg) rec.appendChild(A.htmlEl("div", "fine", msg));
  }
  function showRecording() {
    rec.textContent = "";
    var st = A.htmlEl("div", "rec-status");
    st.append(A.htmlEl("span", "dot"), A.htmlEl("span", "", "Recording 0:00"));
    st.id = "status";
    var bars = A.htmlEl("div", "live-bars"); bars.id = "live";
    for (var i = 0; i < 24; i++) bars.appendChild(document.createElement("i"));
    var stop = A.htmlEl("button", "rec-btn stop"); stop.type = "button"; stop.id = "stop";
    stop.textContent = "Stop recording";
    stop.addEventListener("click", stopRec);
    rec.append(st, bars, stop);
  }
  function showDone() {
    rec.textContent = "";
    rec.appendChild(capsule.el);
    var again = A.htmlEl("button", "link-btn", "Delete and record again"); again.type = "button"; again.id = "redo";
    again.addEventListener("click", function () { capsule.audio.pause(); state.audio = null; ticket.update(state); showIdle(); });
    rec.appendChild(again);
  }
  function start() {
    if (!navigator.mediaDevices || !window.MediaRecorder) return showIdle("This browser can't record audio. You can still send the ticket without it.");
    navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } }).then(function (s) {
      stream = s; chunks = [];
      var type = pickType();
      mr = type ? new MediaRecorder(s, { mimeType: type, audioBitsPerSecond: 12000 }) : new MediaRecorder(s, { audioBitsPerSecond: 12000 });
      mr.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      mr.onstop = finish;
      mr.start(1000);
      startedAt = Date.now();
      showRecording();
      meter(s);
      timer = setInterval(function () {
        var sec = (Date.now() - startedAt) / 1000;
        var el = $("status"); if (el) el.lastChild.textContent = "Recording " + A.fmtClock(sec);
        if (sec >= MAXSEC) stopRec();
      }, 250);
    }).catch(function () { showIdle("Microphone is blocked. Allow it in your browser, or skip the voice note."); });
  }
  function meter(s) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      analyser = ctx.createAnalyser(); analyser.fftSize = 256;
      ctx.createMediaStreamSource(s).connect(analyser);
      var buf = new Uint8Array(analyser.frequencyBinCount);
      (function tick() {
        analyser.getByteFrequencyData(buf);
        var bars = $("live"); if (!bars) return;
        for (var i = 0; i < bars.children.length; i++) bars.children[i].style.height = Math.max(4, buf[i * 2] / 255 * 28) + "px";
        raf = requestAnimationFrame(tick);
      })();
    } catch (e) { /* the meter is a bonus */ }
  }
  function stopRec() {
    clearInterval(timer); cancelAnimationFrame(raf);
    if (mr && mr.state !== "inactive") mr.stop();
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    if (ctx) { ctx.close().catch(function () {}); ctx = null; }
  }
  function finish() {
    var seconds = Math.min(MAXSEC, (Date.now() - startedAt) / 1000);
    var blob = new Blob(chunks, { type: (mr && mr.mimeType) || "audio/webm" });
    if (blob.size > MAXBYTES) { return showIdle("That recording is too big for a link. Try a shorter one."); }
    peaksOf(blob).then(function (peaks) {
      state.audio = { blob: blob, seconds: Math.round(seconds * 10) / 10, peaks: peaks };
      capsule.setSource(URL.createObjectURL(blob), state.audio.seconds, peaks);
      showDone();
      ticket.update({ color: state.color, shape: state.shape, title: state.title, date: state.date, time: state.time, note: state.note, name: state.name, audio: true, peaks: peaks });
    });
  }
  function peaksOf(blob) {
    var N = 36;
    function fake() { var a = []; for (var i = 0; i < N; i++) a.push(25 + ((i * 53) % 55)); return a; }
    return blob.arrayBuffer().then(function (ab) {
      var c = new (window.AudioContext || window.webkitAudioContext)();
      return c.decodeAudioData(ab).then(function (buf) {
        var d = buf.getChannelData(0), step = Math.floor(d.length / N) || 1, out = [], max = 0.0001, i, j;
        for (i = 0; i < N; i++) { var s = 0; for (j = 0; j < step; j++) s += Math.abs(d[i * step + j] || 0); out.push(s / step); max = Math.max(max, out[i]); }
        c.close();
        return out.map(function (v) { return Math.round(Math.max(0.12, v / max) * 100); });
      });
    }).catch(fake);
  }
  showIdle();

  // Submit: build the link in the browser. Nothing is sent anywhere.
  function toBytes(blob) { return blob.arrayBuffer().then(function (ab) { return new Uint8Array(ab); }); }
  var linkEl = $("link"), shown = null;
  $("form").addEventListener("submit", function (e) {
    e.preventDefault();
    var err = $("error"); err.textContent = "";
    if (!state.title.trim()) return err.textContent = "Add an event title.";
    if (!state.date) return err.textContent = "Pick a date.";
    if (!state.note.trim()) return err.textContent = "Add a short note.";
    var btn = $("submit"); btn.disabled = true;
    var t = { title: state.title, date: state.date, time: state.time, note: state.note, name: state.name, color: state.color, shape: state.shape };
    var go = state.audio ? toBytes(state.audio.blob).then(function (bytes) {
      t.audio = { bytes: bytes, mime: state.audio.blob.type || "audio/webm", seconds: state.audio.seconds, peaks: state.audio.peaks };
    }) : Promise.resolve();
    go.then(function () { return C.encode(t); }).then(function (payload) {
      var link = new URL("./", location.href); link.hash = "t=" + payload;
      showResult(link.href);
      btn.disabled = false;
    }).catch(function (ex) {
      err.textContent = ex && ex.friendly ? ex.message : "Could not build the link in this browser.";
      btn.disabled = false;
    });
  });
  function showResult(href) {
    shown = href;
    linkEl.value = href;
    $("linklen").textContent = "Link length: " + href.length.toLocaleString("en-US") + " characters";
    var w = $("linkwarn");
    if (href.length > C.LIMITS.warnChars) {
      w.textContent = "This link is long. Some chat apps cut links over about 40,000 characters. Try a shorter voice note, or skip it.";
      w.classList.remove("hidden");
    } else w.classList.add("hidden");
    $("open").href = href;
    $("share").classList.toggle("hidden", !navigator.share);
    $("result").classList.remove("hidden");
    $("result").scrollIntoView({ behavior: "smooth", block: "center" });
  }
  function copyText(text) {
    function fallback() {
      linkEl.focus(); linkEl.select();
      var ok = false; try { ok = document.execCommand("copy"); } catch (e) { /* no clipboard */ }
      return ok ? Promise.resolve() : Promise.reject(new Error("copy failed"));
    }
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).catch(fallback);
    return fallback();
  }
  $("copy").addEventListener("click", function () {
    var b = this;
    copyText(shown).then(function () { b.textContent = "Copied ✓"; }, function () { b.textContent = "Press and hold the link to copy"; linkEl.select(); })
      .then(function () { setTimeout(function () { b.textContent = "Copy link"; }, 2200); });
  });
  $("share").addEventListener("click", function () {
    navigator.share({ title: state.title || "admit two", text: "You’re invited ✦", url: shown }).catch(function () { /* the user closed the share sheet */ });
  });
  linkEl.addEventListener("focus", function () { linkEl.select(); });
  window.__state = state;
})();
