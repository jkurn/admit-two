window.AdmitTwoLanding = function () {
  var A = window.AdmitTwo;
  var examples = [
    { title: "surprise birthday dinner", color: "sage", date: "2026-07-18", time: "19:00", note: "bring your appetite", name: "Ira", shape: 1 },
    { title: "emergency ice cream meeting", color: "pink", date: "2026-08-08", time: "15:00", note: "it's urgent, trust me", name: "Ira", shape: 1 },
    { title: "movie night, just us two", color: "grey", date: "2026-09-05", time: "20:00", note: "I'll bring the popcorn", name: "Ira", shape: 1 },
  ];
  var host = document.getElementById("tilt");
  var t = A.createTicket({ data: examples[0] });
  host.appendChild(t.el);
  A.setPage(examples[0].color);
  A.enableTilt(host);
  var i = 0, reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function next() {
    i = (i + 1) % examples.length;
    var ex = examples[i];
    t.el.classList.add("fade-swap", "out");        // text fades out
    setTimeout(function () {
      t.update(ex);                                // color changes while the text is hidden, so both fade together
      A.setPage(ex.color);
      t.el.classList.remove("out");                // text fades back in
    }, 450);
  }
  if (!reduce) setInterval(next, 4200);
  window.__cycle = next; // lets a test step the loop
};
