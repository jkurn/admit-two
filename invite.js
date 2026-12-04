(function () {
  var A = window.AdmitTwo, C = window.AdmitCodec;
  var $ = function (id) { return document.getElementById(id); };
  var tilt = null, url = null;
  function show(which) {
    ["landing", "invite", "oops"].forEach(function (id) { $(id).hidden = id !== which; });
  }
  function oops(msg) {
    $("oops-msg").textContent = msg + " Ask the sender for a new link.";
    A.setPage("grey");
    document.title = "Invite can’t be opened · admit two";
    show("oops");
  }
  function render(data) {
    var host = $("itilt"), voice = $("voice");
    host.textContent = ""; voice.textContent = ""; voice.classList.add("hidden");
    if (url) { URL.revokeObjectURL(url); url = null; }
    $("h1").textContent = data.title;
    document.title = data.title + " · admit two";
    var shown = { title: data.title, note: data.note, name: data.name, date: data.date, time: data.time, color: data.color, shape: data.shape, audio: !!data.audio, peaks: data.audio ? data.audio.peaks : [] };
    var t = A.createTicket({ data: shown });
    host.appendChild(t.el);
    A.enableTilt(host);
    if (data.audio) {
      var cap = A.createCapsule();
      url = URL.createObjectURL(new Blob([data.audio.bytes], { type: data.audio.mime }));
      cap.setSource(url, data.audio.seconds, data.audio.peaks);
      voice.classList.remove("hidden");
      voice.appendChild(cap.el);
      voice.appendChild(A.htmlEl("p", "eyebrow", "A little message for you"));
      voice.lastChild.style.margin = "4px 0 0";
      t.playBtn.addEventListener("click", function () { cap.btn.click(); });
    }
    A.setPage(data.color);
    show("invite");
  }
  var seq = 0, landingStarted = false;
  function route() {
    var mine = ++seq;
    if (!C.hasTicketHash(location.hash)) {
      show("landing");
      if (!landingStarted) { landingStarted = true; window.AdmitTwoLanding(); }
      document.title = "admit two";
      return;
    }
    if (!window.CompressionStream || !window.DecompressionStream) return oops("This browser is too old to open the invite.");
    C.decode(location.hash).then(function (d) { if (mine === seq) render(d); })
      .catch(function (e) { if (mine === seq) oops(e && e.friendly ? e.message : "Something went wrong."); });
  }
  window.addEventListener("hashchange", route);
  route();
})();
