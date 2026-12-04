/* admit two: ticket <-> URL hash codec. Works in a browser and in Node 18+.
 * Layout before compression (all bytes):
 *   ver(1)=1, color(1), shape(1), time slot 0-47 (1), jsonLen(2, big endian), json (utf-8),
 *   hasAudio(1); if 1: seconds*10 (2), mime code (1), peak count (1), peaks (n), audio bytes (rest)
 * Then deflate-raw, then base64url. */
(function (root) {
  var COLORS = ["sage", "grey", "purple", "pink", "beige"];
  var MIMES = ["audio/webm", "audio/ogg", "audio/mp4"];
  var LIMITS = {
    title: 30, note: 34, name: 20,
    audioSeconds: 15,        // the recorder stops here
    audioMaxBytes: 40000,    // decoded audio, a generous ceiling for 15 s of low-bitrate Opus
    hashMaxChars: 60000,     // the invite page refuses longer links
    warnChars: 40000,        // the create page warns past this
    inflatedMaxBytes: 80000, // stops a small hash from expanding into a huge buffer
  };

  function BadTicket(message) { var e = new Error(message); e.name = "BadTicket"; e.friendly = true; return e; }

  function toB64u(bytes) {
    var s = "";
    for (var i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function fromB64u(str) {
    if (!/^[A-Za-z0-9_-]*$/.test(str) || str.length % 4 === 1) throw BadTicket("This link looks damaged.");
    var b = str.replace(/-/g, "+").replace(/_/g, "/");
    while (b.length % 4) b += "=";
    var s = atob(b), out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  function pipe(bytes, stream, maxOut) {
    var reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
    var parts = [], total = 0;
    return (function pump() {
      return reader.read().then(function (r) {
        if (r.done) {
          var out = new Uint8Array(total), at = 0;
          parts.forEach(function (p) { out.set(p, at); at += p.length; });
          return out;
        }
        total += r.value.length;
        if (maxOut && total > maxOut) { reader.cancel(); throw BadTicket("This link is too big to open."); }
        parts.push(r.value);
        return pump();
      });
    })();
  }
  function deflate(bytes) { return pipe(bytes, new CompressionStream("deflate-raw")); }
  function inflate(bytes) {
    return pipe(bytes, new DecompressionStream("deflate-raw"), LIMITS.inflatedMaxBytes).catch(function (e) {
      if (e && e.friendly) throw e;
      throw BadTicket("This link looks damaged.");
    });
  }

  function realDate(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return false;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
  }
  function slotOf(t) {
    var m = /^(\d{2}):(\d{2})$/.exec(t || "");
    if (!m || +m[1] > 23 || (m[2] !== "00" && m[2] !== "30")) return -1;
    return +m[1] * 2 + (m[2] === "30" ? 1 : 0);
  }
  function slotTime(i) { return String(Math.floor(i / 2)).padStart(2, "0") + ":" + (i % 2 ? "30" : "00"); }
  function cleanText(v, key, lo, hi, label) {
    if (typeof v !== "string") throw BadTicket(label + " is missing.");
    v = v.trim();
    if (/[\x00-\x1f\x7f]/.test(v)) throw BadTicket(label + " has odd characters.");
    if (v.length < lo) throw BadTicket(label + " is required.");
    if (v.length > hi) throw BadTicket(label + " must be at most " + hi + " characters.");
    return v;
  }

  // ticket: {title, note, name, date, time, color, shape, audio?: {bytes: Uint8Array, mime, seconds, peaks}}
  function validate(t) {
    var out = {
      title: cleanText(t.title, "title", 1, LIMITS.title, "The title"),
      note: cleanText(t.note, "note", 1, LIMITS.note, "The note"),
      name: cleanText(t.name == null ? "" : t.name, "name", 0, LIMITS.name, "The name"),
    };
    if (!realDate(t.date)) throw BadTicket("The date is not a real day.");
    out.date = t.date;
    if (slotOf(t.time) < 0) throw BadTicket("The time must be on the hour or half hour.");
    out.time = t.time;
    if (COLORS.indexOf(t.color) < 0) throw BadTicket("The color is not in the palette.");
    out.color = t.color;
    if (t.shape !== 1 && t.shape !== 2 && t.shape !== 3) throw BadTicket("The ticket type must be 1, 2, or 3.");
    out.shape = t.shape;
    if (t.audio) {
      var a = t.audio, mime = String(a.mime || "").split(";")[0].trim().toLowerCase();
      if (MIMES.indexOf(mime) < 0) throw BadTicket("That audio format is not supported.");
      if (!(a.bytes instanceof Uint8Array) || !a.bytes.length) throw BadTicket("The voice note is empty.");
      if (a.bytes.length > LIMITS.audioMaxBytes) throw BadTicket("The voice note is too big. Record a shorter one.");
      var secs = Math.round(Number(a.seconds) * 10) / 10;
      if (!(secs >= 0 && secs <= LIMITS.audioSeconds + 0.5)) throw BadTicket("The voice note can be at most " + LIMITS.audioSeconds + " seconds.");
      var peaks = (a.peaks || []).slice(0, 64).map(function (p) { return Math.max(0, Math.min(100, Math.round(+p || 0))); });
      out.audio = { bytes: a.bytes, mime: mime, seconds: secs, peaks: peaks };
    }
    return out;
  }

  function pack(t) {
    var enc = new TextEncoder();
    var json = enc.encode(JSON.stringify({ t: t.title, n: t.note, m: t.name, d: t.date }));
    var a = t.audio;
    var size = 6 + json.length + 1 + (a ? 4 + a.peaks.length + a.bytes.length : 0);
    var b = new Uint8Array(size), i = 0;
    b[i++] = 1; b[i++] = COLORS.indexOf(t.color); b[i++] = t.shape; b[i++] = slotOf(t.time);
    b[i++] = json.length >> 8; b[i++] = json.length & 255;
    b.set(json, i); i += json.length;
    if (!a) { b[i++] = 0; return b; }
    b[i++] = 1;
    var s10 = Math.round(a.seconds * 10);
    b[i++] = s10 >> 8; b[i++] = s10 & 255;
    b[i++] = MIMES.indexOf(a.mime);
    b[i++] = a.peaks.length;
    b.set(a.peaks, i); i += a.peaks.length;
    b.set(a.bytes, i);
    return b;
  }

  function unpack(b) {
    if (b.length < 7 || b[0] !== 1) throw BadTicket("This link looks damaged or comes from a newer version.");
    var jl = (b[4] << 8) | b[5], i = 6;
    if (i + jl + 1 > b.length) throw BadTicket("This link looks damaged.");
    var f;
    try { f = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(b.subarray(i, i + jl))); }
    catch (e) { throw BadTicket("This link looks damaged."); }
    if (!f || typeof f !== "object") throw BadTicket("This link looks damaged.");
    i += jl;
    var t = { title: f.t, note: f.n, name: f.m, date: f.d, time: slotTime(b[3]), color: COLORS[b[1]], shape: b[2] };
    if (b[3] > 47) t.time = "";
    var has = b[i++];
    if (has === 1) {
      if (i + 4 > b.length) throw BadTicket("This link looks damaged.");
      var seconds = ((b[i] << 8) | b[i + 1]) / 10, mime = MIMES[b[i + 2]], n = b[i + 3];
      i += 4;
      if (i + n > b.length) throw BadTicket("This link looks damaged.");
      var peaks = Array.prototype.slice.call(b.subarray(i, i + n)); i += n;
      t.audio = { bytes: b.slice(i), mime: mime, seconds: seconds, peaks: peaks };
    } else if (has !== 0) throw BadTicket("This link looks damaged.");
    return validate(t);
  }

  // Returns Promise<string> (the base64url payload, without "#t=")
  function encode(ticket) {
    return Promise.resolve().then(function () { return deflate(pack(validate(ticket))); }).then(toB64u);
  }
  // Takes the payload or a full location hash like "#t=...". Returns Promise<ticket>. Rejects with a friendly Error.
  function decode(hashOrPayload) {
    return Promise.resolve().then(function () {
      var s = String(hashOrPayload || "").replace(/^#/, "");
      if (s.indexOf("t=") === 0) s = s.slice(2);
      if (!s) throw BadTicket("This link has no ticket in it.");
      if (s.length > LIMITS.hashMaxChars) throw BadTicket("This link is too long to open.");
      return inflate(fromB64u(s));
    }).then(unpack);
  }
  function hasTicketHash(hash) { return /^#t=/.test(hash || ""); }

  var api = { encode: encode, decode: decode, validate: validate, hasTicketHash: hasTicketHash, LIMITS: LIMITS, COLORS: COLORS, MIMES: MIMES };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.AdmitCodec = api;
})(typeof window !== "undefined" ? window : globalThis);
