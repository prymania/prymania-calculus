// ============================================================
//  กราฟโต้ตอบ (interactive widgets) สำหรับเว็บแคลคูลัส
//  ใช้: <div class="widget" data-w="secant" data-f="x^2" ...></div>
// ============================================================
(function () {
  "use strict";
  // สีกราฟ 2 ชุด: สว่าง / มืด (html.dark จากปุ่ม 🌙 ใน ink.js) — เฉดเดียวกัน แต่ชุดมืดสว่างขึ้นให้เห็นบนพื้นเข้ม
  var LIGHT = { grape: "#5B45C9", coral: "#E0533F", mint: "#14A08E", mango: "#E39B00", sky: "#2F80ED", rose: "#E04A6E",
    ink: "#17202D", mute: "#8492A6", grid: "#EDF0F4", axis: "#6B7789", bg: "#FFFFFF" };
  var DARK = { grape: "#A897FF", coral: "#FF7B67", mint: "#2FCAB4", mango: "#F2B63C", sky: "#5BA1FF", rose: "#F26C90",
    ink: "#E4E9F0", mute: "#98A3B3", grid: "#2C3541", axis: "#8A96A8", bg: "#1F2630" };
  var C = {};
  function applyTheme() {
    var src = document.documentElement.classList.contains("dark") ? DARK : LIGHT;
    for (var k in src) C[k] = src[k];
  }
  applyTheme();
  window.addEventListener("themechange", function () {
    applyTheme();
    window.dispatchEvent(new Event("resize"));   // ทุก widget วาดใหม่เมื่อ resize อยู่แล้ว
  });

  // ---------- ตัวแปลงนิพจน์คณิตศาสตร์ (รองรับ ^, ลบหน้าเลข, คูณแบบไม่ต้องเขียน *, |x|) ----------
  var FN = { sqrt: Math.sqrt, abs: Math.abs, sin: Math.sin, cos: Math.cos, tan: Math.tan, ln: Math.log, log: Math.log, exp: Math.exp };
  var CONST = { pi: Math.PI, e: Math.E };
  function compile(src) {
    var s = String(src).replace(/\*\*/g, "^").replace(/\s+/g, ""), i = 0;
    var toks = [];
    while (i < s.length) {
      var ch = s[i], m;
      if ((m = /^\d*\.?\d+(?:e[+-]?\d+)?/i.exec(s.slice(i))) && /[\d.]/.test(ch)) { toks.push({ t: "n", v: parseFloat(m[0]) }); i += m[0].length; continue; }
      if (/[a-zA-Z]/.test(ch)) {
        m = /^[a-zA-Z]+/.exec(s.slice(i))[0];
        // แยกชื่อที่ติดกัน เช่น "xsqrt" หรือ "xx"
        var w = m, out = [];
        while (w.length) {
          var hit = null;
          ["sqrt", "abs", "sin", "cos", "tan", "exp", "ln", "log", "pi", "e", "x"].some(function (k) { if (w.indexOf(k) === 0) { hit = k; return true; } return false; });
          if (!hit) throw new Error("ไม่รู้จัก '" + w + "'");
          out.push(hit); w = w.slice(hit.length);
        }
        out.forEach(function (k) { toks.push({ t: "id", v: k }); });
        i += m.length; continue;
      }
      if ("+-*/^()|,".indexOf(ch) >= 0) { toks.push({ t: ch }); i++; continue; }
      throw new Error("อักขระ '" + ch + "' ใช้ไม่ได้");
    }
    var p = 0;
    function peek() { return toks[p]; }
    function eat(t) { if (!toks[p] || toks[p].t !== t) throw new Error("รูปแบบนิพจน์ไม่ถูกต้อง"); p++; }
    function startsFactor(k) { return k && (k.t === "n" || k.t === "id" || k.t === "("); }
    function expr() {
      var a = term();
      while (peek() && (peek().t === "+" || peek().t === "-")) {
        var op = toks[p++].t, b = term();
        a = (function (A, b, plus) {
          return plus ? function (x) { return A(x) + b(x); } : function (x) { return A(x) - b(x); };
        })(a, b, op === "+");
      }
      return a;
    }
    function term() {
      var a = unary();
      for (;;) {
        var k = peek();
        if (k && (k.t === "*" || k.t === "/")) {
          p++; var b = unary(), A = a;
          a = k.t === "*" ? (function (A, b) { return function (x) { return A(x) * b(x); }; })(A, b)
                          : (function (A, b) { return function (x) { return A(x) / b(x); }; })(A, b);
        } else if (startsFactor(k)) {
          var b2 = power(), A2 = a;
          a = (function (A, b) { return function (x) { return A(x) * b(x); }; })(A2, b2);
        } else break;
      }
      return a;
    }
    function unary() {
      var k = peek();
      if (k && k.t === "-") { p++; var u = unary(); return function (x) { return -u(x); }; }
      if (k && k.t === "+") { p++; return unary(); }
      return power();
    }
    function power() {
      var b = primary();
      if (peek() && peek().t === "^") {
        p++; var e = unary();
        return function (x) {
          var B = b(x), E = e(x);
          if (B < 0 && Math.abs(E - Math.round(E)) > 1e-12) {        // เช่น x^(1/3) ของจำนวนลบ
            var q = Math.round(1 / E);
            if (Math.abs(1 / E - q) < 1e-9 && q % 2) return -Math.pow(-B, E);
          }
          return Math.pow(B, E);
        };
      }
      return b;
    }
    function primary() {
      var k = toks[p++];
      if (!k) throw new Error("นิพจน์ไม่ครบ");
      if (k.t === "n") { var v = k.v; return function () { return v; }; }
      if (k.t === "(") { var e = expr(); eat(")"); return e; }
      if (k.t === "|") { var e2 = expr(); eat("|"); return function (x) { return Math.abs(e2(x)); }; }
      if (k.t === "id") {
        if (k.v === "x") return function (x) { return x; };
        if (CONST[k.v] !== undefined) { var c = CONST[k.v]; return function () { return c; }; }
        var f = FN[k.v];
        if (peek() && peek().t === "(") { p++; var arg = expr(); eat(")"); return function (x) { return f(arg(x)); }; }
        var arg2 = power();                                            // เช่น sqrt x
        return function (x) { return f(arg2(x)); };
      }
      throw new Error("รูปแบบนิพจน์ไม่ถูกต้อง");
    }
    var fn = expr();
    if (p !== toks.length) throw new Error("รูปแบบนิพจน์ไม่ถูกต้อง");
    return function (x) { var y = fn(x); return typeof y === "number" ? y : NaN; };
  }
  window.CalcCompile = compile;

  var deriv = function (f, x) { var h = 1e-5 * Math.max(1, Math.abs(x)); return (f(x + h) - f(x - h)) / (2 * h); };
  function simpson(f, a, b, n) {
    n = n || 2000; var h = (b - a) / n, s = f(a) + f(b);
    for (var i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * f(a + i * h);
    return s * h / 3;
  }
  function fmt(v, d) {
    if (!isFinite(v)) return isNaN(v) ? "หาค่าไม่ได้" : (v > 0 ? "∞" : "−∞");
    d = d === undefined ? 4 : d;
    var r = Math.round(v * Math.pow(10, d)) / Math.pow(10, d);
    if (Object.is(r, -0)) r = 0;
    return String(r).replace("-", "−");
  }
  function niceStep(r) {
    var raw = r / 8, mag = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / mag;
    return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * mag;
  }

  // ---------- ตัววาดกราฟบน canvas ----------
  function Plot(canvas, xr, yr) {
    this.cv = canvas; this.ctx = canvas.getContext("2d"); this.xr = xr; this.yr = yr;
  }
  Plot.prototype.size = function () {
    var dpr = window.devicePixelRatio || 1, w = this.cv.clientWidth, h = this.cv.clientHeight;
    this.cv.width = w * dpr; this.cv.height = h * dpr; this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = w; this.h = h; this.pl = 40; this.pr = 12; this.pt = 12; this.pb = 26;
  };
  Plot.prototype.X = function (x) { return this.pl + (x - this.xr[0]) / (this.xr[1] - this.xr[0]) * (this.w - this.pl - this.pr); };
  Plot.prototype.Y = function (y) { return this.pt + (this.yr[1] - y) / (this.yr[1] - this.yr[0]) * (this.h - this.pt - this.pb); };
  Plot.prototype.invX = function (px) { return this.xr[0] + (px - this.pl) / (this.w - this.pl - this.pr) * (this.xr[1] - this.xr[0]); };
  Plot.prototype.clear = function () {
    var c = this.ctx, xr = this.xr, yr = this.yr, self = this;
    this.size(); c.clearRect(0, 0, this.w, this.h);
    var sx = niceStep(xr[1] - xr[0]), sy = niceStep(yr[1] - yr[0]);
    c.lineWidth = 1; c.strokeStyle = C.grid; c.font = "11px JetBrains Mono, monospace"; c.fillStyle = C.mute;
    var ax = Math.min(Math.max(0, yr[0]), yr[1]), ay = Math.min(Math.max(0, xr[0]), xr[1]);
    for (var gx = Math.ceil(xr[0] / sx) * sx; gx <= xr[1] + 1e-9; gx += sx) {
      var X = this.X(gx); c.beginPath(); c.moveTo(X, this.pt); c.lineTo(X, this.h - this.pb); c.stroke();
      if (Math.abs(gx) > 1e-9) { c.textAlign = "center"; c.fillText(fmt(gx, 3), X, Math.min(this.Y(ax) + 14, this.h - 8)); }
    }
    for (var gy = Math.ceil(yr[0] / sy) * sy; gy <= yr[1] + 1e-9; gy += sy) {
      var Y = this.Y(gy); c.beginPath(); c.moveTo(this.pl, Y); c.lineTo(this.w - this.pr, Y); c.stroke();
      if (Math.abs(gy) > 1e-9) { c.textAlign = "right"; c.fillText(fmt(gy, 3), Math.max(this.X(ay) - 5, 34), Y + 4); }
    }
    c.strokeStyle = C.axis; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(this.pl, this.Y(ax)); c.lineTo(this.w - this.pr, this.Y(ax)); c.stroke();
    c.beginPath(); c.moveTo(this.X(ay), this.pt); c.lineTo(this.X(ay), this.h - this.pb); c.stroke();
    c.textAlign = "right"; c.fillText("0", this.X(ay) - 4, this.Y(ax) + 13);
    // พื้นที่วาด (clip)
    c.save(); c.beginPath(); c.rect(this.pl, this.pt, this.w - this.pl - this.pr, this.h - this.pt - this.pb); c.clip();
    this._clipped = true; void self;
  };
  Plot.prototype.done = function () { if (this._clipped) { this.ctx.restore(); this._clipped = false; } };
  Plot.prototype.curve = function (f, color, width, dash, from, to) {
    var c = this.ctx, a = from === undefined ? this.xr[0] : from, b = to === undefined ? this.xr[1] : to;
    var n = 700, span = this.yr[1] - this.yr[0], prev = null;
    c.strokeStyle = color; c.lineWidth = width || 2.6; c.setLineDash(dash || []); c.lineJoin = "round"; c.lineCap = "round";
    c.beginPath();
    for (var i = 0; i <= n; i++) {
      var x = a + (b - a) * i / n, y = f(x);
      if (!isFinite(y) || (prev !== null && Math.abs(y - prev) > span * 1.5)) { prev = isFinite(y) ? y : null; if (isFinite(y)) c.moveTo(this.X(x), this.Y(y)); continue; }
      var Y = this.Y(Math.max(Math.min(y, this.yr[1] + span * 2), this.yr[0] - span * 2));
      if (prev === null) c.moveTo(this.X(x), Y); else c.lineTo(this.X(x), Y);
      prev = y;
    }
    c.stroke(); c.setLineDash([]);
  };
  Plot.prototype.line = function (x1, y1, x2, y2, color, width, dash) {
    var c = this.ctx; c.strokeStyle = color; c.lineWidth = width || 1.6; c.setLineDash(dash || []);
    c.beginPath(); c.moveTo(this.X(x1), this.Y(y1)); c.lineTo(this.X(x2), this.Y(y2)); c.stroke(); c.setLineDash([]);
  };
  Plot.prototype.dot = function (x, y, color, open, r) {
    var c = this.ctx; r = r || 5.5; c.beginPath(); c.arc(this.X(x), this.Y(y), r, 0, 7);
    if (open) { c.fillStyle = C.bg; c.fill(); c.lineWidth = 2.4; c.strokeStyle = color; c.stroke(); }
    else { c.fillStyle = color; c.fill(); c.lineWidth = 1.5; c.strokeStyle = C.bg; c.stroke(); }
  };
  Plot.prototype.text = function (s, x, y, color, align, dy) {
    var c = this.ctx; c.font = "bold 13px Anuphan, sans-serif"; c.textAlign = align || "left";
    c.lineWidth = 4; c.strokeStyle = C.bg; c.strokeText(s, this.X(x), this.Y(y) + (dy || 0));
    c.fillStyle = color; c.fillText(s, this.X(x), this.Y(y) + (dy || 0));
  };
  Plot.prototype.fillBetween = function (f, a, b, color, alpha) {
    var c = this.ctx, n = 300; c.globalAlpha = alpha || 0.22; c.fillStyle = color; c.beginPath();
    c.moveTo(this.X(a), this.Y(0));
    for (var i = 0; i <= n; i++) { var x = a + (b - a) * i / n, y = f(x); c.lineTo(this.X(x), this.Y(isFinite(y) ? y : 0)); }
    c.lineTo(this.X(b), this.Y(0)); c.closePath(); c.fill(); c.globalAlpha = 1;
  };
  Plot.prototype.rect = function (x0, x1, y, color, alpha) {
    var c = this.ctx, X0 = this.X(x0), X1 = this.X(x1), Y0 = this.Y(0), Y1 = this.Y(y);
    c.globalAlpha = alpha || 0.28; c.fillStyle = color; c.fillRect(X0, Math.min(Y0, Y1), X1 - X0, Math.abs(Y1 - Y0));
    c.globalAlpha = 0.9; c.strokeStyle = color; c.lineWidth = 1; c.strokeRect(X0, Math.min(Y0, Y1), X1 - X0, Math.abs(Y1 - Y0)); c.globalAlpha = 1;
  };

  function autoY(f, xr) {
    var vals = [];
    for (var i = 0; i <= 400; i++) { var y = f(xr[0] + (xr[1] - xr[0]) * i / 400); if (isFinite(y)) vals.push(y); }
    if (!vals.length) return [-10, 10];
    vals.sort(function (a, b) { return a - b; });
    var lo = vals[Math.floor(vals.length * 0.03)], hi = vals[Math.ceil(vals.length * 0.97) - 1];
    lo = Math.min(lo, 0); hi = Math.max(hi, 0);
    if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
    var pad = (hi - lo) * 0.12; return [lo - pad, hi + pad];
  }
  function nums(s, d) { return s ? s.split(",").map(Number) : d; }
  function el(tag, attrs, html) { var e = document.createElement(tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (html !== undefined) e.innerHTML = html; return e; }
  function shell(box, title, tag) {
    box.innerHTML = "";
    var head = el("div", { "class": "widget-head" }, '<span class="tag">' + (tag || "ลองเล่น") + "</span>" + title);
    var body = el("div", { "class": "widget-body" });
    var cv = el("canvas"); body.appendChild(cv);
    var ctl = el("div", { "class": "wctl" }), out = el("div", { "class": "wout" });
    body.appendChild(ctl); body.appendChild(out);
    box.appendChild(head); box.appendChild(body);
    if (box.dataset.h) cv.style.height = box.dataset.h + "px";
    return { cv: cv, ctl: ctl, out: out, body: body };
  }
  function slider(ctl, label, min, max, step, val) {
    var lab = el("label", {}, label), r = el("input", { type: "range", min: min, max: max, step: step, value: val });
    lab.appendChild(r); ctl.appendChild(lab); return r;
  }
  function onResize(fn) { var t; window.addEventListener("resize", function () { clearTimeout(t); t = setTimeout(fn, 80); }); }

  // ---------- 1) ลิมิต: x เข้าใกล้ a จากสองฝั่ง ----------
  function approach(box) {
    var d = box.dataset, a = parseFloat(d.a), fl = compile(d.fl || d.f), fr = compile(d.fr || d.f);
    var xr = nums(d.x, [a - 3, a + 3]), yr = nums(d.y, null);
    var u = shell(box, d.title || "ให้ x วิ่งเข้าหา " + a + " จากทั้งสองฝั่ง");
    var fv = function (x) { return x < a ? fl(x) : x > a ? fr(x) : (d.fa !== undefined ? parseFloat(d.fa) : NaN); };
    if (!yr) yr = autoY(fv, xr);
    var P = new Plot(u.cv, xr, yr);
    var r = slider(u.ctl, "ระยะห่าง δ", 0, 3, 0.05, 0);
    u.ctl.appendChild(el("span", { "class": "wnote" }, "เลื่อนไปทางขวา → δ เล็กลงเรื่อย ๆ (1 → 0.001)"));
    function draw() {
      var dl = Math.pow(10, -parseFloat(r.value)), xl = a - dl, xR = a + dl, yl = fl(xl), yR = fr(xR);
      var Ll = fl(a - 1e-7), Lr = fr(a + 1e-7);
      P.clear();
      P.curve(fl, C.grape, 2.8, null, xr[0], a); P.curve(fr, C.grape, 2.8, null, a, xr[1]);
      P.line(xl, 0, xl, yl, C.mint, 1.4, [4, 4]); P.line(xR, 0, xR, yR, C.coral, 1.4, [4, 4]);
      P.line(xr[0], yl, xl, yl, C.mint, 1.2, [2, 4]); P.line(xr[0], yR, xR, yR, C.coral, 1.2, [2, 4]);
      if (isFinite(Ll)) P.dot(a, Ll, C.grape, true, 5.5);
      if (isFinite(Lr) && Math.abs(Lr - Ll) > 1e-6) P.dot(a, Lr, C.grape, true, 5.5);
      if (d.fa !== undefined) P.dot(a, parseFloat(d.fa), C.grape, false, 5.5);
      P.dot(xl, yl, C.mint, false, 6.5); P.dot(xR, yR, C.coral, false, 6.5);
      P.done();
      var same = Math.abs(Ll - Lr) < 1e-4;
      u.out.innerHTML = '<span class="pos">ฝั่งซ้าย x = ' + fmt(xl, 4) + " → f(x) = " + fmt(yl, 4) + "</span>" +
        '<span class="hot">ฝั่งขวา x = ' + fmt(xR, 4) + " → f(x) = " + fmt(yR, 4) + "</span>" +
        "<span>" + (same ? "ทั้งสองฝั่งเข้าใกล้ " + fmt(Ll, 3) + " ⇒ ลิมิต = " + fmt(Ll, 3) : "ซ้ายเข้าใกล้ " + fmt(Ll, 3) + " แต่ขวาเข้าใกล้ " + fmt(Lr, 3) + " ⇒ ลิมิตหาค่าไม่ได้") + "</span>";
    }
    r.addEventListener("input", draw); onResize(draw); draw();
  }

  // ---------- 2) เส้นตัด → เส้นสัมผัส ----------
  function secant(box) {
    var d = box.dataset, f = compile(d.f), x0 = parseFloat(d.x0), xr = nums(d.x, [x0 - 3, x0 + 4]);
    var yr = nums(d.y, null) || autoY(f, xr);
    var u = shell(box, d.title || "เส้นตัด (secant) กลายเป็นเส้นสัมผัส (tangent) เมื่อ h → 0");
    var P = new Plot(u.cv, xr, yr);
    var r = slider(u.ctl, "h", 0, 3, 0.02, 0);
    var tg = el("label", {}, '<input type="checkbox" checked> แสดงเส้นสัมผัสจริง'); u.ctl.appendChild(tg);
    var cb = tg.querySelector("input");
    function draw() {
      var h = 2 * Math.pow(10, -parseFloat(r.value) * 1.1), y0 = f(x0), y1 = f(x0 + h), m = (y1 - y0) / h, mt = deriv(f, x0);
      P.clear();
      P.curve(f, C.grape, 2.8);
      if (cb.checked) P.curve(function (x) { return y0 + mt * (x - x0); }, C.mint, 1.6, [6, 5]);
      P.curve(function (x) { return y0 + m * (x - x0); }, C.coral, 2.2);
      P.line(x0, y0, x0 + h, y0, C.mango, 1.6, [3, 3]); P.line(x0 + h, y0, x0 + h, y1, C.mango, 1.6, [3, 3]);
      P.dot(x0, y0, C.grape); P.dot(x0 + h, y1, C.coral);
      P.text("P", x0, y0, C.grape, "right", -10); P.text("Q", x0 + h, y1, C.coral, "left", -10);
      P.done();
      u.out.innerHTML = "<span>h = " + fmt(h, 5) + "</span><span>Δy = f(x+h) − f(x) = " + fmt(y1 - y0, 5) + "</span>" +
        '<span class="hot">ความชันเส้นตัด Δy/Δx = ' + fmt(m, 5) + "</span>" + '<span class="pos">ความชันเส้นสัมผัส f′(' + fmt(x0, 3) + ") = " + fmt(mt, 4) + "</span>";
    }
    r.addEventListener("input", draw); cb.addEventListener("change", draw); onResize(draw); draw();
  }

  // ---------- 3) เลื่อนเส้นสัมผัสไปตามกราฟ ----------
  function critPoints(f, xr) {
    var res = [], n = 800, prev = null, px = null;
    for (var i = 0; i <= n; i++) {
      var x = xr[0] + (xr[1] - xr[0]) * i / n, g = deriv(f, x);
      if (prev !== null && isFinite(g) && isFinite(prev) && (g === 0 || prev * g < 0)) {
        var lo = px, hi = x;
        for (var k = 0; k < 60; k++) { var mid = (lo + hi) / 2; if (deriv(f, lo) * deriv(f, mid) <= 0) hi = mid; else lo = mid; }
        var c = (lo + hi) / 2; if (!res.length || Math.abs(res[res.length - 1] - c) > 1e-4) res.push(c);
      }
      // จุดที่ความชันแตะ 0 แต่ไม่เปลี่ยนเครื่องหมาย (เช่น x^3)
      if (prev !== null && Math.abs(g) < 1e-3 && Math.abs(prev) < 1e-2) {
        var c2 = Math.round(x * 1000) / 1000; if (Math.abs(deriv(f, c2)) < 1e-6 && (!res.length || Math.abs(res[res.length - 1] - c2) > 1e-2)) res.push(c2);
      }
      prev = g; px = x;
    }
    return res;
  }
  function tangent(box) {
    var d = box.dataset, f = compile(d.f), xr = nums(d.x, [-4, 4]), yr = nums(d.y, null) || autoY(f, xr);
    var u = shell(box, d.title || "เลื่อนจุดไปตามกราฟ ดูความชันและเส้นสัมผัส");
    var P = new Plot(u.cv, xr, yr), crit = critPoints(f, xr);
    var x0 = d.x0 !== undefined ? parseFloat(d.x0) : (xr[0] + xr[1]) / 2;
    var r = slider(u.ctl, "x", xr[0], xr[1], (xr[1] - xr[0]) / 400, x0);
    var dragging = false;
    function draw() {
      var x = parseFloat(r.value), y = f(x), m = deriv(f, x), state = Math.abs(m) < 0.02 ? 0 : m > 0 ? 1 : -1;
      var col = state === 1 ? C.mint : state === -1 ? C.rose : C.mango;
      P.clear();
      if (d.bands !== "0") {   // แถบสีบอกช่วงเพิ่ม/ลด
        var pts = [xr[0]].concat(crit, [xr[1]]);
        for (var i = 0; i < pts.length - 1; i++) {
          var mid = (pts[i] + pts[i + 1]) / 2, s = deriv(f, mid) > 0;
          P.ctx.fillStyle = s ? "rgba(18,181,160,.07)" : "rgba(224,74,110,.07)";
          P.ctx.fillRect(P.X(pts[i]), P.pt, P.X(pts[i + 1]) - P.X(pts[i]), P.h - P.pt - P.pb);
        }
      }
      P.curve(f, C.grape, 2.8);
      P.curve(function (t) { return y + m * (t - x); }, col, 2.2);
      crit.forEach(function (c) { P.dot(c, f(c), C.mango, false, 5); });
      P.dot(x, y, col, false, 7);
      P.done();
      u.out.innerHTML = "<span>x = " + fmt(x, 3) + "</span><span>f(x) = " + fmt(y, 3) + "</span>" +
        '<span class="' + (state === 1 ? "pos" : state === -1 ? "neg" : "hot") + '">ความชัน f′(x) = ' + fmt(m, 3) + " → " +
        (state === 1 ? "ฟังก์ชันเพิ่ม ↗" : state === -1 ? "ฟังก์ชันลด ↘" : "จุดวิกฤต (ความชัน ≈ 0)") + "</span>" +
        (crit.length ? "<span>จุดวิกฤตบนกราฟนี้: x ≈ " + crit.map(function (c) { return fmt(c, 3); }).join(", ") + "</span>" : "");
    }
    function fromEvent(e) {
      var rect = u.cv.getBoundingClientRect(), px = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
      r.value = Math.max(xr[0], Math.min(xr[1], P.invX(px))); draw();
    }
    u.cv.addEventListener("pointerdown", function (e) { dragging = true; fromEvent(e); });
    window.addEventListener("pointermove", function (e) { if (dragging) fromEvent(e); });
    window.addEventListener("pointerup", function () { dragging = false; });
    u.ctl.appendChild(el("span", { "class": "wnote" }, "ลากบนกราฟได้เลย · จุดสีเหลือง = จุดวิกฤต · พื้นเขียว = ช่วงเพิ่ม, พื้นชมพู = ช่วงลด"));
    r.addEventListener("input", draw); onResize(draw); draw();
  }

  // ---------- 4) ผลรวมรีมันน์ → พื้นที่ใต้กราฟ ----------
  function riemann(box) {
    var d = box.dataset, f = compile(d.f), a = parseFloat(d.a), b = parseFloat(d.b);
    var xr = nums(d.x, [a - (b - a) * 0.15, b + (b - a) * 0.15]), yr = nums(d.y, null) || autoY(f, xr);
    var u = shell(box, d.title || "แบ่งพื้นที่เป็นสี่เหลี่ยมผืนผ้า ยิ่งแบ่งมาก ยิ่งใกล้ค่าจริง");
    var P = new Plot(u.cv, xr, yr);
    var r = slider(u.ctl, "จำนวนสี่เหลี่ยม n", 1, 80, 1, d.n || 4);
    var sel = el("select", {}, '<option value="l">ใช้ขอบซ้าย</option><option value="m" selected>ใช้จุดกึ่งกลาง</option><option value="r">ใช้ขอบขวา</option>');
    var lab = el("label", {}, "ความสูงจาก "); lab.appendChild(sel); u.ctl.appendChild(lab);
    var exact = simpson(f, a, b);
    function draw() {
      var n = parseInt(r.value, 10), dx = (b - a) / n, s = 0, mode = sel.value;
      P.clear();
      for (var i = 0; i < n; i++) {
        var xl = a + i * dx, xs = mode === "l" ? xl : mode === "r" ? xl + dx : xl + dx / 2, h = f(xs);
        s += h * dx; P.rect(xl, xl + dx, h, h >= 0 ? C.grape : C.rose, 0.25);
      }
      P.curve(f, C.coral, 2.8); P.line(a, yr[0], a, yr[1], C.mute, 1, [3, 4]); P.line(b, yr[0], b, yr[1], C.mute, 1, [3, 4]);
      P.done();
      u.out.innerHTML = "<span>n = " + n + "</span><span>Δx = " + fmt(dx, 4) + "</span>" +
        '<span class="hot">ผลรวมพื้นที่สี่เหลี่ยม ≈ ' + fmt(s, 4) + '</span><span class="pos">∫ จาก ' + fmt(a) + " ถึง " + fmt(b) + " = " + fmt(exact, 4) + "</span>" +
        "<span>คลาดเคลื่อน " + fmt(Math.abs(s - exact), 4) + "</span>";
    }
    r.addEventListener("input", draw); sel.addEventListener("change", draw); onResize(draw); draw();
  }

  // ---------- 5) ห้องทดลองกราฟ ----------
  function playground(box) {
    var d = box.dataset;
    var u = shell(box, "พิมพ์ฟังก์ชันอะไรก็ได้ แล้วดูกราฟ ความชัน และพื้นที่", "ห้องทดลอง");
    u.cv.style.height = "420px";
    var row1 = el("div", { "class": "wctl" }), row2 = el("div", { "class": "wctl" });
    u.body.insertBefore(row1, u.ctl); u.body.insertBefore(row2, u.ctl);
    function inp(row, label, val, cls) { var l = el("label", {}, label), i = el("input", { type: "text", value: val }); if (cls) i.className = cls; l.appendChild(i); row.appendChild(l); return i; }
    var fi = inp(row1, "f(x) =", d.f || "x^3 - 3x", "wide"), xa = inp(row1, "x จาก", "-3"), xb = inp(row1, "ถึง", "3");
    var cbD = el("label", {}, '<input type="checkbox" checked> กราฟ f′(x)'), cbT = el("label", {}, '<input type="checkbox" checked> เส้นสัมผัส'),
        cbA = el("label", {}, '<input type="checkbox"> พื้นที่ใต้กราฟ');
    row2.appendChild(cbD); row2.appendChild(cbT); row2.appendChild(cbA);
    var ia = inp(row2, "a =", "0"), ib = inp(row2, "b =", "2");
    var r = slider(u.ctl, "จุดสัมผัส x₀", -3, 3, 0.01, 1);
    var pre = el("div", { "class": "presets" });
    ["x^2", "x^3 - 3x", "-(x^2) + 6x + 10", "x^4/4 - x^3 + x^2 + 4", "(x^2-1)/(x-1)", "1/x", "sqrt(x)", "|x|", "sin(x)", "2x^3 - 3x^2 - 12x + 5"].forEach(function (s) {
      var b = el("button", { type: "button" }, s); b.addEventListener("click", function () { fi.value = s; draw(true); }); pre.appendChild(b);
    });
    u.body.appendChild(pre);
    var f = null, xr = [-3, 3], yr = [-5, 5];
    function draw(rescale) {
      try { f = compile(fi.value); } catch (e) { u.out.innerHTML = '<span class="neg">⚠ ' + e.message + "</span>"; return; }
      var A = parseFloat(xa.value), B = parseFloat(xb.value);
      if (!(B > A)) { u.out.innerHTML = '<span class="neg">⚠ ช่วง x ไม่ถูกต้อง</span>'; return; }
      if (rescale || xr[0] !== A || xr[1] !== B) { xr = [A, B]; yr = autoY(f, xr); r.min = A; r.max = B; r.step = (B - A) / 600; }
      var P = new Plot(u.cv, xr, yr), x0 = parseFloat(r.value), y0 = f(x0), m = deriv(f, x0);
      var showA = cbA.querySelector("input").checked, a = parseFloat(ia.value), b = parseFloat(ib.value);
      P.clear();
      if (showA && b > a) { P.fillBetween(function (x) { var y = f(x); return y > 0 ? y : 0; }, a, b, C.grape, 0.25); P.fillBetween(function (x) { var y = f(x); return y < 0 ? y : 0; }, a, b, C.rose, 0.25); }
      if (cbD.querySelector("input").checked) P.curve(function (x) { return deriv(f, x); }, C.mango, 2, [7, 5]);
      P.curve(f, C.grape, 2.8);
      if (cbT.querySelector("input").checked && isFinite(y0)) { P.curve(function (x) { return y0 + m * (x - x0); }, C.coral, 2); P.dot(x0, y0, C.coral, false, 6.5); }
      P.done();
      var html = "<span>f(" + fmt(x0, 3) + ") = " + fmt(y0, 4) + "</span>" + '<span class="' + (m > 0 ? "pos" : m < 0 ? "neg" : "hot") + '">f′(' + fmt(x0, 3) + ") ≈ " + fmt(m, 4) + "</span>";
      if (showA && b > a) {
        var net = simpson(f, a, b), abs = simpson(function (x) { return Math.abs(f(x)); }, a, b);
        html += '<span class="hot">∫ₐᵇ f(x)dx ≈ ' + fmt(net, 4) + '</span><span class="pos">พื้นที่จริง ∫|f(x)|dx ≈ ' + fmt(abs, 4) + "</span>";
      }
      u.out.innerHTML = html + '<span>เส้นทึบม่วง = f(x) · เส้นประเหลือง = f′(x)</span>';
    }
    [fi, xa, xb, ia, ib].forEach(function (i) { i.addEventListener("change", function () { draw(i === fi); }); });
    [cbD, cbT, cbA].forEach(function (c) { c.querySelector("input").addEventListener("change", function () { draw(); }); });
    r.addEventListener("input", function () { draw(); }); onResize(function () { draw(); }); draw(true);
  }

  function button(ctl, label, cls) {
    var b = el("button", { type: "button" }, label); if (cls) b.className = cls; ctl.appendChild(b); return b;
  }

  // ---------- 6) หารากด้วยการแบ่งครึ่งช่วง (bisection) ----------
  function bisection(box) {
    var d = box.dataset, f = compile(d.f), A = parseFloat(d.a), B = parseFloat(d.b);
    var xr = nums(d.x, [A - (B - A) * 0.2, B + (B - A) * 0.2]), yr = nums(d.y, null) || autoY(f, xr);
    var u = shell(box, d.title || "หารากด้วยการแบ่งครึ่งช่วง (เหมือน binary search)");
    var P = new Plot(u.cv, xr, yr), lo, hi, n;
    var bStep = button(u.ctl, "แบ่งครึ่ง 1 ครั้ง"), bReset = button(u.ctl, "เริ่มใหม่", "alt");
    function reset() { lo = A; hi = B; n = 0; draw(); }
    function draw() {
      var mid = (lo + hi) / 2, fm = f(mid);
      P.clear();
      P.ctx.fillStyle = "rgba(47,128,237,.10)"; P.ctx.fillRect(P.X(lo), P.pt, P.X(hi) - P.X(lo), P.h - P.pt - P.pb);
      P.line(lo, yr[0], lo, yr[1], C.sky, 1.4, [4, 4]); P.line(hi, yr[0], hi, yr[1], C.sky, 1.4, [4, 4]);
      P.curve(f, C.grape, 2.8);
      P.dot(lo, f(lo), f(lo) < 0 ? C.rose : C.mint); P.dot(hi, f(hi), f(hi) < 0 ? C.rose : C.mint);
      P.dot(mid, 0, C.mango, false, 6);
      P.done();
      u.out.innerHTML = "<span>ครั้งที่ " + n + "</span><span>ช่วง [" + fmt(lo, 6) + ", " + fmt(hi, 6) + "]</span>" +
        '<span class="hot">กว้าง ' + fmt(hi - lo, 6) + "</span>" +
        "<span>จุดกึ่งกลาง " + fmt(mid, 6) + " → f(" + fmt(mid, 6) + ") = " + fmt(fm, 5) + "</span>";
    }
    bStep.addEventListener("click", function () {
      var mid = (lo + hi) / 2;
      if (f(lo) * f(mid) <= 0) hi = mid; else lo = mid;
      n++; draw();
    });
    bReset.addEventListener("click", reset);
    u.ctl.appendChild(el("span", { "class": "wnote" }, "จุดเขียว = f บวก · จุดชมพู = f ลบ · รากต้องอยู่ระหว่างจุดที่เครื่องหมายต่างกันเสมอ"));
    onResize(draw); reset();
  }

  // ---------- 7) gradient descent: กลิ้งลงหาจุดต่ำสุด ----------
  function gradient(box) {
    var d = box.dataset, f = compile(d.f), x0 = parseFloat(d.x0), xr = nums(d.x, [-2, 8]), yr = nums(d.y, null) || autoY(f, xr);
    var u = shell(box, d.title || "Gradient descent: ก้าวสวนทางกับความชัน");
    var P = new Plot(u.cv, xr, yr), path;
    var r = slider(u.ctl, "ขนาดก้าว (learning rate)", 0.02, 1.1, 0.01, d.lr || 0.1);
    var b1 = button(u.ctl, "ก้าว 1 ครั้ง"), b10 = button(u.ctl, "ก้าว 10 ครั้ง"), b0 = button(u.ctl, "เริ่มใหม่", "alt");
    function reset() { path = [x0]; draw(); }
    function step(k) {
      for (var i = 0; i < k; i++) {
        var x = path[path.length - 1], nx = x - parseFloat(r.value) * deriv(f, x);
        if (!isFinite(nx) || Math.abs(nx) > 1e6) break;
        path.push(nx);
      }
      draw();
    }
    function draw() {
      var x = path[path.length - 1], m = deriv(f, x);
      P.clear();
      P.curve(f, C.grape, 2.8);
      for (var i = 1; i < path.length; i++) P.line(path[i - 1], f(path[i - 1]), path[i], f(path[i]), C.coral, 1.6, [4, 3]);
      path.forEach(function (p, i) { if (i < path.length - 1) P.dot(p, f(p), C.coral, true, 3.5); });
      P.dot(x, f(x), C.coral, false, 8);
      P.done();
      var off = x < xr[0] || x > xr[1];
      u.out.innerHTML = "<span>ก้าวที่ " + (path.length - 1) + "</span><span>x = " + fmt(x, 4) + "</span>" +
        '<span class="hot">f(x) = ' + fmt(f(x), 4) + "</span>" + "<span>ความชัน f′(x) = " + fmt(m, 4) + "</span>" +
        (off ? '<span class="neg">หลุดออกนอกกราฟ — ก้าวใหญ่เกินไป!</span>' : Math.abs(m) < 1e-3 ? '<span class="pos">ถึงจุดต่ำสุดแล้ว (ความชัน ≈ 0)</span>' : "");
    }
    b1.addEventListener("click", function () { step(1); });
    b10.addEventListener("click", function () { step(10); });
    b0.addEventListener("click", reset); r.addEventListener("input", reset);
    u.ctl.appendChild(el("span", { "class": "wnote" }, "กฎ: x ใหม่ = x − (ขนาดก้าว) × f′(x) · ลองปรับขนาดก้าวให้เล็กมาก กลาง ๆ และใหญ่เกิน 1"));
    onResize(draw); reset();
  }

  // ---------- 8) ตัวละครกระโดด: ตำแหน่ง ความเร็ว ความเร่ง ----------
  function jump(box) {
    var d = box.dataset, area = d.area === "1";
    var u = shell(box, d.title || "ตัวละครกระโดด: ความสูง ความเร็ว และความเร่ง");
    var rv = slider(u.ctl, "ความเร็วตอนกระโดด v₀", 2, 15, 0.5, d.v0 || 10);
    var rg = slider(u.ctl, "แรงโน้มถ่วง g", 1, 20, 0.1, d.g || 9.8);
    var rt = slider(u.ctl, "เวลา t", 0, 1, 0.001, 0.4);
    var bPlay = button(u.ctl, "▶ กระโดด!"), timer = null;
    function draw() {
      var v0 = parseFloat(rv.value), g = parseFloat(rg.value), T = 2 * v0 / g, t = parseFloat(rt.value) * T;
      var y = function (s) { return v0 * s - g * s * s / 2; }, v = function (s) { return v0 - g * s; };
      var top = Math.max(v0, v0 * v0 / (2 * g));
      var P = new Plot(u.cv, [0, T * 1.08], [-v0 * 1.15, top * 1.15]);
      P.clear();
      if (area) {
        P.fillBetween(function (s) { return s <= t ? Math.max(v(s), 0) : 0; }, 0, t, C.coral, 0.22);
        P.fillBetween(function (s) { return s <= t ? Math.min(v(s), 0) : 0; }, 0, t, C.rose, 0.22);
      }
      P.curve(function () { return -g; }, C.mint, 2, [6, 5], 0, T);
      P.curve(v, C.coral, 2.2, null, 0, T);
      P.curve(y, C.grape, 3, null, 0, T);
      P.line(t, -v0 * 1.15, t, top * 1.15, C.mute, 1, [3, 4]);
      P.dot(t, v(t), C.coral, false, 5);
      P.dot(t, y(t), C.grape, false, 9);
      P.text("ความสูง y(t)", T * 0.5, y(T * 0.5), C.grape, "center", -12);
      P.text("ความเร็ว v(t)", T * 0.06, v(T * 0.06), C.coral, "left", -10);
      P.text("ความเร่ง a = −g", T * 0.98, -g, C.mint, "right", -8);
      P.done();
      u.out.innerHTML = "<span>t = " + fmt(t, 3) + " วินาที</span>" +
        '<span class="hot">สูง y = ' + fmt(y(t), 3) + " ม.</span>" +
        '<span class="' + (v(t) >= 0 ? "pos" : "neg") + '">ความเร็ว v = ' + fmt(v(t), 3) + " ม./วิ " + (Math.abs(v(t)) < 0.05 ? "(จุดสูงสุด!)" : v(t) > 0 ? "(กำลังขึ้น)" : "(กำลังตก)") + "</span>" +
        "<span>ความเร่ง a = " + fmt(-g, 2) + " ม./วิ²</span><span>ลอยกลางอากาศ " + fmt(T, 3) + " วินาที · สูงสุด " + fmt(v0 * v0 / (2 * g), 3) + " ม.</span>";
    }
    bPlay.addEventListener("click", function () {
      clearInterval(timer); rt.value = 0; var start = performance.now();
      timer = setInterval(function () {
        var p = Math.min((performance.now() - start) / 1600, 1); rt.value = p; draw();
        if (p >= 1) clearInterval(timer);
      }, 16);
    });
    [rv, rg, rt].forEach(function (r) { r.addEventListener("input", draw); });
    onResize(draw); draw();
  }

  // ---------- สถิติผู้เข้าชม (ภาคผนวก E) · <div class="widget" data-w="stats" data-gc="https://CODE.goatcounter.com"> ----------
  // ใช้ตัวนับสาธารณะของ GoatCounter (/counter/PATH.json, server cache ~4 ชม., วันตามเวลา UTC)
  // ?start=D&end=D รวมชั่วโมง 00:00 ของวันถัดไปด้วย → ดึงยอดสะสม "ตั้งแต่วัน D" แล้วลบกันทีละวันแทน
  function stats(box) {
    var base = box.dataset.gc, dir = location.pathname.replace(/[^\/]*$/, ""), DAYS = 14;
    var TH_M = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
    function get(path, start) {
      return fetch(base + "/counter/" + encodeURIComponent(path) + ".json" + (start ? "?start=" + start : ""))
        .then(function (r) {
          if (r.status === 404) return 0;   // หน้านี้ยังไม่มีคนเข้า
          if (!r.ok) throw new Error("HTTP " + r.status);
          return r.json().then(function (j) { return parseInt(String(j.count).replace(/\D/g, ""), 10) || 0; });
        });
    }
    function fmt(n) { return n.toLocaleString("en-US"); }
    var now = new Date(), days = [];
    for (var i = DAYS - 1; i >= 0; i--) days.push(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i)));
    box.innerHTML = '<div class="widget-head">📊 ผู้เข้าชมเว็บ <span class="tag">' + DAYS + ' วันล่าสุด</span></div>' +
      '<div class="widget-body"><p class="gc-msg">กำลังโหลดสถิติ…</p></div>';
    var body = box.querySelector(".widget-body");
    Promise.all([get("TOTAL")].concat(days.map(function (d) { return get("TOTAL", d.toISOString().slice(0, 10)); })))
      .then(function (r) {
        var total = r[0], cum = r.slice(1), daily = cum.map(function (c, k) { return c - (k + 1 < cum.length ? cum[k + 1] : 0); });
        var max = Math.max.apply(null, daily.concat([1]));
        var tiles = [["วันนี้", daily[DAYS - 1]], ["7 วันล่าสุด", cum[DAYS - 7]], ["ทั้งหมด", total]];
        body.innerHTML = '<div class="gc-tiles">' + tiles.map(function (t) {
            return '<div class="gc-tile"><span>' + t[0] + '</span><b>' + fmt(t[1]) + '</b></div>';
          }).join("") + '</div>' +
          '<div class="gc-chart" role="img" aria-label="จำนวนผู้เข้าชมรายวัน ' + DAYS + ' วันล่าสุด">' + daily.map(function (n, k) {
            return '<div class="gc-col' + (k === DAYS - 1 ? " today" : "") + '" title="' + days[k].getUTCDate() + " " + TH_M[days[k].getUTCMonth()] + ": " + fmt(n) + ' คน">' +
              '<span class="gc-v">' + (n ? fmt(n) : "") + '</span><i style="height:' + (n / max * 100).toFixed(1) + '%"></i></div>';
          }).join("") + '</div>' +
          '<div class="gc-days">' + days.map(function (d, k) {
            return '<span>' + (k === DAYS - 1 ? "วันนี้" : d.getUTCDate() + (k === 0 || d.getUTCDate() === 1 ? " " + TH_M[d.getUTCMonth()] : "")) + '</span>';
          }).join("") + '</div>';
      })
      .catch(function () {
        body.innerHTML = '<p class="gc-msg">⚠ โหลดสถิติไม่ได้ — ต้องต่ออินเทอร์เน็ต และบางครั้ง ad blocker บล็อกไว้</p>';
      });
    // ตารางแยกรายบท: <tr data-gc-path="01-function.html"> … <td class="gc-n"></td>
    document.querySelectorAll("[data-gc-path]").forEach(function (tr) {
      var cell = tr.querySelector(".gc-n"), f = tr.dataset.gcPath;
      get(dir + (f === "index.html" ? "" : f)).then(function (n) { cell.textContent = fmt(n); }, function () { cell.textContent = "–"; });
    });
  }

  // ---------- ส่งข้อความถึงอาจารย์ (ภาคผนวก F) · <div class="widget" data-w="feedback" data-url="WEB_APP_EXEC_URL"><form class="fb-form">… ----------
  // ฟอร์มเขียนไว้ใน src แล้ว widget นี้แค่ผูกการทำงาน · POST แบบ x-www-form-urlencoded (ไม่มี preflight) ไป Apps Script
  // ปุ่มท้ายบทลิงก์มาที่ #ask-N → เลือก "บทที่ N" ให้และเลื่อนมาที่ฟอร์ม · ร่างที่ยังไม่ส่งจำไว้ใน localStorage
  function feedback(box) {
    var url = box.dataset.url, form = box.querySelector("form"), msg = form.msg, btn = form.querySelector("button[type=submit]");
    var status = form.querySelector(".fb-status"), count = form.querySelector(".fb-count"), KEY = "fb-draft", MAX = 2000;
    function say(t, kind) { status.textContent = t; status.className = "fb-status" + (kind ? " " + kind : ""); }
    function upd() { count.textContent = msg.value.length + " / " + MAX; }
    try { var d = localStorage.getItem(KEY); if (d && !msg.value) msg.value = d; } catch (e) {}
    upd();
    msg.addEventListener("input", function () { upd(); try { localStorage.setItem(KEY, msg.value); } catch (e) {} });
    function fromHash() {
      var m = /^#ask-(\d+)$/.exec(location.hash);
      if (!m) return;
      form.chapter.value = "บทที่ " + m[1];
      box.scrollIntoView({ block: "start" });
    }
    fromHash();
    window.addEventListener("hashchange", fromHash);
    if (!url) { btn.disabled = true; say("⚠ ระบบส่งข้อความยังไม่เปิด", "err"); return; }
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      if (msg.value.trim().length < 3) { say("พิมพ์ข้อความก่อนนะ", "err"); msg.focus(); return; }
      btn.disabled = true; btn.textContent = "กำลังส่ง…"; say("");
      fetch(url, { method: "POST", body: new URLSearchParams(new FormData(form)) })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          if (!j.ok) throw new Error(j.error || "ส่งไม่สำเร็จ");
          msg.value = ""; upd();
          try { localStorage.removeItem(KEY); } catch (e) {}
          say("✓ ส่งแล้ว ขอบคุณนะ อาจารย์จะอ่านทุกข้อความ", "ok");
        })
        .catch(function (e) {
          say("⚠ " + (e instanceof TypeError ? "ส่งไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่" : e.message) + " (ข้อความยังอยู่ในช่อง ไม่หาย)", "err");
        })
        .then(function () { btn.disabled = false; btn.textContent = "ส่งข้อความ"; });
    });
  }

  // ---------- คำถามที่พบบ่อย (ภาคผนวก F) · <div class="widget" data-w="faq" data-url="WEB_APP_EXEC_URL"> ----------
  // GET ?action=faq → {ok, items:[{type, chapter, q, a, date}]} เฉพาะข้อที่อาจารย์ติ๊กในชีต · ข้อความใส่ด้วย textContent (กัน HTML) แล้วให้ KaTeX แปลง $…$
  function faq(box) {
    var url = box.dataset.url;
    box.innerHTML = '<div class="widget-head">📚 คำถามที่พบบ่อย <span class="tag faq-n"></span></div>' +
      '<div class="widget-body"><div class="faq-ctl"></div><div class="faq-list"><p class="gc-msg">กำลังโหลดคำถาม…</p></div></div>';
    var list = box.querySelector(".faq-list"), ctl = box.querySelector(".faq-ctl");
    if (!url) { list.innerHTML = '<p class="gc-msg">ยังไม่มีคำถามที่พบบ่อย</p>'; return; }
    function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
    function math(e) {
      if (window.renderMathInElement) renderMathInElement(e, {
        delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }], throwOnError: false });
    }
    fetch(url + "?action=faq").then(function (r) { return r.json(); }).then(function (j) {
      var items = (j && j.items) || [];
      box.querySelector(".faq-n").textContent = items.length + " ข้อ";
      if (!items.length) { list.innerHTML = '<p class="gc-msg">ยังไม่มีคำถามที่ตอบไว้ ถามเป็นคนแรกได้เลย</p>'; return; }
      var chs = [];
      items.forEach(function (it) { if (it.chapter && chs.indexOf(it.chapter) < 0) chs.push(it.chapter); });
      chs.sort(function (a, b) { return a.localeCompare(b, "th", { numeric: true }); });
      var sel = el("select"), q = el("input");
      sel.setAttribute("aria-label", "เลือกบท"); q.type = "search"; q.placeholder = "ค้นคำถาม…"; q.setAttribute("aria-label", "ค้นคำถาม");
      sel.appendChild(el("option", null, "ทุกบท")).value = "";
      chs.forEach(function (c) { sel.appendChild(el("option", null, c)).value = c; });
      ctl.appendChild(sel); ctl.appendChild(q);
      var m = /^#ask-(\d+)$/.exec(location.hash);
      if (m && chs.indexOf("บทที่ " + m[1]) >= 0) sel.value = "บทที่ " + m[1];
      list.innerHTML = "";
      var rows = items.map(function (it) {
        var d = el("details", "faq-item"), s = el("summary");
        s.appendChild(el("span", "faq-chip", it.chapter || "ทั่วไป"));
        s.appendChild(el("span", "faq-q", it.q));
        d.appendChild(s);
        var a = el("div", "faq-a"); a.appendChild(el("div", "faq-at", "อาจารย์ตอบ" + (it.date ? " · " + it.date : "")));
        a.appendChild(el("div", "faq-text", it.a));
        d.appendChild(a); list.appendChild(d);
        return { d: d, it: it, text: (it.q + " " + it.a).toLowerCase() };
      });
      var none = list.appendChild(el("p", "gc-msg", "ไม่พบคำถามที่ตรงกับที่เลือก"));
      function filter() {
        var c = sel.value, t = q.value.trim().toLowerCase(), n = 0;
        rows.forEach(function (r) {
          var show = (!c || r.it.chapter === c) && (!t || r.text.indexOf(t) >= 0);
          r.d.hidden = !show; if (show) n++;
        });
        none.hidden = n > 0;
      }
      sel.addEventListener("change", filter); q.addEventListener("input", filter);
      filter(); math(list);
    }).catch(function () {
      list.innerHTML = '<p class="gc-msg">⚠ โหลดคำถามไม่ได้ ต้องต่ออินเทอร์เน็ต ลองรีเฟรชอีกครั้ง</p>';
    });
  }


  // ---------- 9) เกมทายชาวซอร์ก: เรียนจากตัวอย่าง (training) แล้วสอบด้วยรูปใหม่ (test) ----------
  //  กฎลับ: ชาวซอร์ก = มีตา 3 ดวงขึ้นไป  (สี และหนวด เป็นตัวหลอก)
  function zorg(box) {
    var COL = { g: ["#7BD389", "#3E9E57"], p: ["#B9A3FF", "#6E55D6"], o: ["#FFBE7A", "#D9822B"] };
    // [ตา, สี, หนวด, ใช่ชาวซอร์กไหม]  — ชุดฝึกจงใจให้ 3 ตัวแรกที่ใช่เป็นสีเขียว เพื่อหลอกให้เดาว่า "เขียว = ซอร์ก"
    var TRAIN = [[3, "g", 2, 1], [1, "o", 0, 0], [4, "g", 2, 1], [2, "p", 1, 0], [3, "g", 1, 1],
                 [2, "o", 0, 0], [5, "p", 2, 1], [1, "g", 0, 0], [3, "o", 1, 1], [2, "g", 2, 0]];
    var TEST = [[4, "o", 0, 1], [1, "g", 2, 0], [3, "p", 0, 1], [2, "g", 1, 0], [5, "o", 1, 1], [2, "p", 2, 0]];
    var u = shell(box, box.dataset.title || "ตัวไหนเป็นชาวซอร์ก? เรียนจากตัวอย่าง แล้วสอบด้วยรูปที่ไม่เคยเห็น", "กิจกรรม");
    u.cv.remove();
    var stage = el("div", { "class": "zorg-stage" });
    u.body.insertBefore(stage, u.ctl);
    var bYes = button(u.ctl, "👽 ใช่ชาวซอร์ก"), bNo = button(u.ctl, "🙅 ไม่ใช่"),
        bNext = button(u.ctl, "รูปถัดไป →"), b0 = button(u.ctl, "เริ่มใหม่", "alt");
    var phase, i, score, shown, mem;

    function svg(c) {
      var e = c[0], col = COL[c[1]], ant = c[2], s = '<svg viewBox="0 0 120 120" class="zorg-svg" aria-hidden="true">';
      if (ant >= 1) s += '<path d="M48 34 Q40 14 32 10" stroke="' + col[1] + '" stroke-width="3" fill="none"/><circle cx="32" cy="10" r="5" fill="' + col[1] + '"/>';
      if (ant >= 2) s += '<path d="M72 34 Q80 14 88 10" stroke="' + col[1] + '" stroke-width="3" fill="none"/><circle cx="88" cy="10" r="5" fill="' + col[1] + '"/>';
      s += '<ellipse cx="60" cy="72" rx="40" ry="42" fill="' + col[0] + '" stroke="' + col[1] + '" stroke-width="3"/>';
      var gap = e > 1 ? Math.min(17, 64 / (e - 1)) : 0, r = e >= 4 ? 7 : 9;
      for (var k = 0; k < e; k++) {
        var x = 60 + (k - (e - 1) / 2) * gap, y = 60 - (e >= 3 && (k === 0 || k === e - 1) ? -4 : 0);
        s += '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="#fff" stroke="' + col[1] + '" stroke-width="2"/>' +
             '<circle cx="' + (x + 1.5) + '" cy="' + (y + 1.5) + '" r="' + (r * 0.45) + '" fill="#17202D"/>';
      }
      s += '<path d="M44 88 Q60 100 76 88" stroke="' + col[1] + '" stroke-width="3" fill="none" stroke-linecap="round"/>';
      return s + "</svg>";
    }
    function cur() { return (phase === "train" ? TRAIN : TEST)[i]; }
    function render(msg) {
      var list = phase === "train" ? TRAIN : TEST, label = phase === "train" ? "ช่วงฝึก (training)" : "ช่วงสอบ (test) · รูปใหม่ทั้งหมด";
      if (phase === "done") {
        stage.innerHTML = '<div class="zorg-mem">' + mem.join("") + "</div>";
        u.out.innerHTML = '<span class="hot">สอบได้ ' + score.test + " / " + TEST.length + "</span>" +
          "<span>ช่วงฝึกตอบถูก " + score.train + " / " + TRAIN.length + "</span>" +
          '<span class="pos">กฎลับ: ชาวซอร์กมีตา 3 ดวงขึ้นไป (สีและหนวดไม่เกี่ยว)</span>' +
          (score.test < TEST.length ? '<span class="neg">ถ้าคุณจำว่า “สีเขียว = ซอร์ก” จะตกข้อสอบ นี่คือ overfitting</span>' : "<span>ยอดเยี่ยม! คุณ “generalize” ได้ ไม่ได้แค่จำ</span>");
        bYes.disabled = bNo.disabled = bNext.disabled = true; return;
      }
      stage.innerHTML = '<div class="zorg-card' + (shown ? (shown.ok ? " ok" : " bad") : "") + '">' + svg(cur()) +
        '<div class="zorg-cap">' + label + " · รูปที่ " + (i + 1) + "/" + list.length + "</div></div>" +
        (mem.length ? '<div class="zorg-mem">' + mem.join("") + "</div>" : "");
      u.out.innerHTML = msg || "<span>ดูรูปแล้วทายว่าใช่ชาวซอร์กไหม</span>";
      bYes.disabled = bNo.disabled = !!shown; bNext.disabled = !shown;
    }
    function answer(g) {
      var c = cur(), ok = (g === c[3]);
      shown = { ok: ok };
      score[phase] += ok ? 1 : 0;
      if (phase === "train") mem.push('<span class="zorg-mini' + (c[3] ? " yes" : "") + '" title="' + (c[3] ? "ใช่" : "ไม่ใช่") + '">' + svg(c) + "</span>");
      var msg = ok ? '<span class="pos">ถูก ✓</span>' : '<span class="neg">ผิด ✗ — ตัวนี้' + (c[3] ? "เป็น" : "ไม่ใช่") + "ชาวซอร์ก</span>";
      if (phase === "train") msg += "<span>loss สะสม (จำนวนข้อที่ผิด) = " + (i + 1 - score.train) + "</span><span>ผิดแล้วอย่าลืมปรับ “กฎในหัว”</span>";
      render(msg);
    }
    function next() {
      shown = null; i++;
      if (phase === "train" && i >= TRAIN.length) { phase = "test"; i = 0; render('<span class="hot">จบช่วงฝึก! ต่อไปเป็นรูปที่ไม่เคยเห็น และจะไม่บอกเฉลยจนจบ</span>'); return; }
      if (phase === "test" && i >= TEST.length) { phase = "done"; render(); return; }
      render();
    }
    // ช่วงสอบ: ไม่บอกเฉลยทีละข้อ (เหมือนโมเดลจริงที่ไม่ได้เรียนจาก test set)
    var answerTrain = answer;
    answer = function (g) {
      if (phase !== "test") return answerTrain(g);
      var c = cur(); if (g === c[3]) score.test++;
      shown = { ok: true }; next();
    };
    function reset() { phase = "train"; i = 0; score = { train: 0, test: 0 }; shown = null; mem = []; bYes.disabled = bNo.disabled = false; render(); }
    bYes.addEventListener("click", function () { answer(1); });
    bNo.addEventListener("click", function () { answer(0); });
    bNext.addEventListener("click", next); b0.addEventListener("click", reset);
    reset();
  }

  // ---------- 10) เทรนโมเดล ŷ = w·x ด้วย gradient descent: ซ้าย = ข้อมูล+เส้นทำนาย, ขวา = กราฟ loss L(w) ----------
  //  data-pts="1,2;2,5;3,6"  data-lr="0.02"  data-w0="0"
  function train(box) {
    var d = box.dataset;
    var pts = (d.pts || "1,2;2,5;3,6").split(";").map(function (p) { return p.split(",").map(Number); });
    var Sxx = 0, Sxy = 0, Syy = 0;
    pts.forEach(function (p) { Sxx += p[0] * p[0]; Sxy += p[0] * p[1]; Syy += p[1] * p[1]; });
    var L = function (w) { return Sxx * w * w - 2 * Sxy * w + Syy; }, dL = function (w) { return 2 * Sxx * w - 2 * Sxy; };
    var wBest = Sxy / Sxx, w0 = parseFloat(d.w0 || 0);
    var u = shell(box, d.title || "เทรนโมเดล ŷ = w·x ให้ทายความสูงชาวซอร์กจากจำนวนตา");
    var cv2 = el("canvas"); u.body.insertBefore(cv2, u.ctl);
    var xmax = Math.max.apply(null, pts.map(function (p) { return p[0]; })) + 1,
        ymax = Math.max.apply(null, pts.map(function (p) { return p[1]; })) * 1.35;
    var PD = new Plot(u.cv, [0, xmax], [0, ymax]);
    var wr = [-0.5, 4.5], PL = new Plot(cv2, wr, [-0.08 * L(wr[1]), L(wr[1]) * 1.05]);
    var r = slider(u.ctl, "learning rate η", 0.005, 0.08, 0.005, d.lr || 0.02);
    var b1 = button(u.ctl, "เทรน 1 รอบ"), b10 = button(u.ctl, "เทรน 10 รอบ"), b0 = button(u.ctl, "เริ่มใหม่", "alt");
    var path;
    function draw() {
      var w = path[path.length - 1], wv = Math.max(Math.min(w, 1e6), -1e6);
      PD.clear();
      pts.forEach(function (p) { PD.line(p[0], p[1], p[0], wv * p[0], C.rose, 1.6, [4, 3]); });
      PD.curve(function (x) { return wv * x; }, C.sky, 2.6);
      pts.forEach(function (p) { PD.dot(p[0], p[1], C.mint, false, 6.5); });
      PD.text("ŷ = " + fmt(w, 3) + "x", xmax * 0.06, ymax * 0.9, C.sky, "left");
      PD.text("จำนวนตา x →", xmax * 0.98, ymax * 0.06, C.mute, "right");
      PD.done();
      PL.clear();
      PL.curve(L, C.grape, 2.8);
      for (var k = 1; k < path.length; k++) PL.line(path[k - 1], L(path[k - 1]), path[k], L(path[k]), C.coral, 1.6, [4, 3]);
      path.forEach(function (p, k) { if (k < path.length - 1) PL.dot(p, L(p), C.coral, true, 3.5); });
      PL.dot(w, L(w), C.coral, false, 8);
      PL.text("L(w)", 0.35, L(wr[1]) * 0.92, C.grape, "left");
      PL.text("w →", wr[1] - 0.1, L(wr[1]) * 0.04, C.mute, "right");
      PL.done();
      var off = w < wr[0] || w > wr[1] || !isFinite(w), m = dL(w);
      u.out.innerHTML = "<span>รอบที่ " + (path.length - 1) + "</span><span>w = " + fmt(w, 4) + "</span>" +
        '<span class="hot">loss L(w) = ' + fmt(L(w), 4) + "</span><span>L′(w) = " + fmt(m, 4) + "</span>" +
        (off ? '<span class="neg">w กระเด็นออกนอกกราฟ — learning rate ใหญ่เกิน 1/' + fmt(Sxx, 0) + " ≈ " + fmt(1 / Sxx, 4) + "</span>"
             : Math.abs(w - wBest) < 1e-3 ? '<span class="pos">เทรนเสร็จ! w ≈ ' + fmt(wBest, 4) + " (L′(w) ≈ 0)</span>" : "");
    }
    function step(k) {
      for (var i = 0; i < k; i++) {
        var w = path[path.length - 1], nw = w - parseFloat(r.value) * dL(w);
        if (!isFinite(nw) || Math.abs(nw) > 1e6) break;
        path.push(nw);
      }
      draw();
    }
    function reset() { path = [w0]; draw(); }
    b1.addEventListener("click", function () { step(1); });
    b10.addEventListener("click", function () { step(10); });
    b0.addEventListener("click", reset); r.addEventListener("input", reset);
    u.ctl.appendChild(el("span", { "class": "wnote" }, "จุดเขียว = ข้อมูลจริง · เส้นประแดง = ความผิดพลาด · กฎ: w ใหม่ = w − η·L′(w)"));
    onResize(draw); reset();
  }


  // ---------- ทายใจอาจารย์: อาจารย์คิดเลข 1–N ในใจ นิสิตทาย แล้วกดตามที่อาจารย์ตอบ · <div class="widget" data-w="guess" data-max="100"> ----------
  function guess(box) {
    var d = box.dataset, N = parseInt(d.max || "100", 10);
    var u = shell(box, d.title || ("ทายใจอาจารย์: อาจารย์คิดเลข 1–" + N + " ไว้ในใจ"), "ทายใจอาจารย์");
    u.cv.style.height = "96px";
    var ctx = u.cv.getContext("2d");
    var lab = el("label", {}, "เลขที่ทาย"), inp = el("input", { type: "number", min: 1, max: N });
    lab.appendChild(inp); u.ctl.appendChild(lab);
    var bLow = button(u.ctl, "↑ น้อยไป"), bHigh = button(u.ctl, "↓ มากไป"), bOk = button(u.ctl, "✓ ถูก!"), bNew = button(u.ctl, "เริ่มเกมใหม่", "alt");
    var log = el("ol", { "class": "guess-log" }); u.body.appendChild(log);
    var lo, hi, hist, done, note;
    function hint() { inp.value = ""; inp.placeholder = lo + "–" + hi; }
    function newGame() {
      lo = 1; hi = N; hist = []; done = false; log.innerHTML = "";
      note = "ให้อาจารย์คิดเลขในใจ แล้วนิสิตพิมพ์เลขที่ทาย";
      hint(); draw();
    }
    function answer(r) {
      if (done) return;
      var g = Math.round(parseFloat(inp.value));
      if (!(g >= 1 && g <= N)) { note = "พิมพ์เลขที่ทาย (" + lo + "–" + hi + ") ก่อนกด"; draw(); inp.focus(); return; }
      hist.push([g, r]);
      var li = el("li", {}, "ทายครั้งที่ <b>" + hist.length + "</b> เลข <b>" + g + "</b> → " +
        (r === "low" ? "น้อยไป ↑" : r === "high" ? "มากไป ↓" : "<b>ถูก!</b> 🎉"));
      li.className = r === "ok" ? "ok" : "";
      log.appendChild(li);
      if (r === "low") lo = Math.max(lo, g + 1); else if (r === "high") hi = Math.min(hi, g - 1); else { done = true; lo = hi = g; }
      if (done) note = "🎉 ทายถูกในครั้งที่ " + hist.length + " — อาจารย์คิดเลข " + g;
      else if (lo > hi) note = "ไม่มีเลขไหนเข้าเงื่อนไขแล้ว — ลองเช็กว่าตอบ มากไป/น้อยไป ถูกทุกครั้งไหม 😅";
      else { note = "เลขที่ยังเป็นไปได้ " + lo + "–" + hi + " (เหลือ " + (hi - lo + 1) + " ตัว)"; hint(); inp.focus(); }
      draw();
    }
    function draw() {
      var dpr = window.devicePixelRatio || 1, w = u.cv.clientWidth, h = u.cv.clientHeight;
      u.cv.width = w * dpr; u.cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = C.bg; ctx.fillRect(0, 0, w, h);
      var L = 24, R = w - 24, Y = 52;
      function X(v) { return L + (v - 0.5) / N * (R - L); }
      ctx.fillStyle = C.grid; ctx.fillRect(L, Y - 9, R - L, 18);
      if (lo <= hi) {
        ctx.fillStyle = done ? C.mint : C.sky; ctx.globalAlpha = 0.35;
        ctx.fillRect(X(lo - 0.5), Y - 9, X(hi + 0.5) - X(lo - 0.5), 18); ctx.globalAlpha = 1;
      }
      ctx.font = "12px sans-serif"; ctx.textAlign = "center"; ctx.fillStyle = C.mute;
      ctx.fillText("1", X(1), Y + 26); ctx.fillText(String(N), X(N), Y + 26);
      hist.forEach(function (h, i) {
        var x = X(h[0]), last = i === hist.length - 1;
        ctx.strokeStyle = h[1] === "ok" ? C.mint : C.coral; ctx.lineWidth = last ? 3 : 1.5;
        ctx.beginPath(); ctx.moveTo(x, Y - 14); ctx.lineTo(x, Y + 14); ctx.stroke();
        if (last) { ctx.fillStyle = C.ink; ctx.fillText(String(h[0]), x, Y - 20); }
      });
      if (!done && lo <= hi) { ctx.fillStyle = C.sky; ctx.fillText(lo === hi ? String(lo) : lo + "–" + hi, (X(lo - 0.5) + X(hi + 0.5)) / 2, Y + 26); }
      u.out.innerHTML = "<span" + (done ? ' class="pos"' : lo > hi ? ' class="neg"' : "") + ">" + note + "</span>" +
        "<span>ทายไปแล้ว " + hist.length + " ครั้ง</span>";
      [bLow, bHigh, bOk].forEach(function (b) { b.disabled = done || lo > hi; });
    }
    bLow.addEventListener("click", function () { answer("low"); });
    bHigh.addEventListener("click", function () { answer("high"); });
    bOk.addEventListener("click", function () { answer("ok"); });
    bNew.addEventListener("click", newGame);
    u.ctl.appendChild(el("span", { "class": "wnote" }, "พิมพ์เลขที่ทาย แล้วกดตามที่อาจารย์ตอบ · แถบฟ้า = เลขที่ยังเป็นไปได้ · ลองนับว่าถ้าทายตรงกลางทุกครั้ง ใช้มากสุดกี่ครั้ง"));
    onResize(draw); newGame();
  }

  // ---------- 11) กฎลูกโซ่ = วิธีที่ AI เรียนรู้: โซ่ w →(×x)→ ŷ →(−y)→ e →(²)→ L + กราฟ L(w) กับเส้นสัมผัส ----------
  //  <div class="widget" data-w="chainai" data-x="2" data-y="6" data-w0="1" data-lr="0.05"></div>
  function chainai(box) {
    var d = box.dataset, X = parseFloat(d.x || 2), Y = parseFloat(d.y || 6), w0 = parseFloat(d.w0 || 1), lr = parseFloat(d.lr || 0.05);
    var DW = 0.01, wr = [-1, 5];
    var Lf = function (w) { var e = w * X - Y; return e * e; };
    var u = shell(box, d.title || "ขยับปุ่ม w แล้วดูผลส่งต่อไปตามโซ่ → loss");
    u.cv.style.height = "230px";
    var cv2 = el("canvas"); cv2.style.height = "250px"; cv2.style.marginTop = "10px"; u.body.insertBefore(cv2, u.ctl);
    var Lmax = Math.max(Lf(wr[0]), Lf(wr[1])), PL = new Plot(cv2, wr, [-0.08 * Lmax, Lmax * 1.05]);
    var r = slider(u.ctl, "ปุ่ม w", wr[0], wr[1], 0.01, w0);
    var bF = button(u.ctl, "▶ ขยับ w ไป +0.01"), bB = button(u.ctl, "◀ ย้อนกลับหา dL/dw"),
        bS = button(u.ctl, "เดิน 1 ก้าว"), b0 = button(u.ctl, "เริ่มใหม่", "alt");
    u.ctl.appendChild(el("span", { "class": "wnote" },
      "▶ = ส่งการขยับไปข้างหน้าทีละข้อ · ◀ = คูณอัตราย้อนจาก L กลับมาหา w (backpropagation) · เดิน 1 ก้าว: w ใหม่ = w − " + lr + "·dL/dw"));
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var w = w0, path = [w0], mode = null, prog = 3, raf = 0, ball = null;

    function vals(w) {
      var yh = w * X, e = yh - Y, L = e * e;
      return { yh: yh, e: e, L: L, rate: [X, 1, 2 * e], g: 2 * e * X, dL: Lf(w + DW) - L };
    }
    function drawChain() {
      var cv = u.cv, c = cv.getContext("2d"), dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
      cv.width = W * dpr; cv.height = H * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
      var v = vals(w), small = W < 520, R = small ? 21 : Math.min(31, W / 17), pad = R + (small ? 6 : 14), cy = 104;
      var xs = [0, 1, 2, 3].map(function (i) { return pad + i * (W - 2 * pad) / 3; });
      var fs = small ? 11.5 : 13;
      var names = ["w", "ŷ", "e", "L"], cap = ["ปุ่มที่ปรับได้", "ค่าที่ทาย", "ผิดไปเท่าไร", "loss"];
      var nv = [w, v.yh, v.e, v.L], ops = ["× " + fmt(X, 3), "− " + fmt(Y, 3), "( )²"];
      var rateTxt = ["×" + fmt(X, 3), "×1", (small ? "×" : "×2e = ×") + fmt(2 * v.e, 2)];
      // ข้อไหนสว่าง: ▶ เดินจากซ้ายไปขวา · ◀ เดินจากขวาไปซ้าย
      function nodeLit(k) { return mode === "fwd" ? prog >= k : mode === "bwd" ? prog >= 3 - k : false; }
      function linkAct(i) { return mode === "fwd" ? prog > i && prog < i + 1 : mode === "bwd" ? prog > 2 - i && prog < 3 - i : false; }
      function linkDone(i) { return mode === "fwd" ? prog >= i + 1 : mode === "bwd" ? prog >= 3 - i : false; }
      var hi = mode === "bwd" ? C.coral : C.sky;
      c.textAlign = "center"; c.textBaseline = "middle";
      for (var i = 0; i < 3; i++) {
        var a = xs[i] + R + 4, b = xs[i + 1] - R - 4, col = linkAct(i) || linkDone(i) ? hi : C.axis;
        c.strokeStyle = col; c.fillStyle = col; c.lineWidth = linkAct(i) || linkDone(i) ? 3 : 1.8;
        c.beginPath(); c.moveTo(a, cy); c.lineTo(b - 6, cy); c.stroke();
        c.beginPath(); c.moveTo(b, cy); c.lineTo(b - 9, cy - 5); c.lineTo(b - 9, cy + 5); c.closePath(); c.fill();
        c.font = "bold " + fs + "px JetBrains Mono, monospace"; c.fillStyle = C.ink; c.fillText(ops[i], (a + b) / 2, cy - 14);
        c.font = "bold " + (fs - 0.5) + "px JetBrains Mono, monospace"; c.fillStyle = C.mango;
        c.fillText(rateTxt[i], (a + b) / 2, cy + 16);
        if (linkAct(i)) {                                         // จุดวิ่งตามโซ่
          var f = mode === "fwd" ? prog - i : 1 - (prog - (2 - i)), px = a + (b - a) * f;
          c.beginPath(); c.arc(px, cy, 7, 0, 7); c.fillStyle = hi; c.fill();
        }
      }
      for (var k = 0; k < 4; k++) {
        var lit = nodeLit(k);
        c.beginPath(); c.arc(xs[k], cy, R, 0, 7); c.fillStyle = C.bg; c.fill();
        c.lineWidth = lit ? 3.4 : 2; c.strokeStyle = lit ? hi : (k === 0 ? C.grape : k === 3 ? C.coral : C.mute); c.stroke();
        c.font = "bold " + (fs + 4) + "px Anuphan, sans-serif"; c.fillStyle = k === 0 ? C.grape : k === 3 ? C.coral : C.ink;
        c.fillText(names[k], xs[k], cy - R - 34);
        c.font = (fs - 1) + "px Anuphan, sans-serif"; c.fillStyle = C.mute; c.fillText(cap[k], xs[k], cy - R - 15);
        c.font = "bold " + fs + "px JetBrains Mono, monospace"; c.fillStyle = C.ink; c.fillText(fmt(nv[k], 2), xs[k], cy);
      }
      // แถวล่าง: ▶ ค่าที่เปลี่ยน (Δ) · ◀ อนุพันธ์ของ L เทียบแต่ละข้อ
      var by = cy + R + 40;
      if (mode) {
        var top = mode === "fwd" ? ["Δw", "Δŷ", "Δe", "ΔL"] : ["dL/dw", "dL/dŷ", "dL/de", "dL/dL"];
        var val = mode === "fwd" ? [DW, X * DW, X * DW, v.dL] : [v.g, 2 * v.e, 2 * v.e, 1];
        for (k = 0; k < 4; k++) {
          if (!nodeLit(k)) continue;
          c.font = (fs - 0.5) + "px JetBrains Mono, monospace"; c.fillStyle = C.mute; c.fillText(top[k], xs[k], by);
          c.font = "bold " + (fs + 1) + "px JetBrains Mono, monospace"; c.fillStyle = hi;
          var sv = fmt(val[k], mode === "fwd" ? 4 : 2); if (val[k] > 0 && mode === "fwd") sv = "+" + sv;
          c.fillText(sv, xs[k], by + 18);
        }
      } else {
        c.font = fs + "px Anuphan, sans-serif"; c.fillStyle = C.mute;
        c.fillText(small ? "เลขสีเหลือง = อัตราขยายของแต่ละข้อ" : "ตัวเลขสีเหลือง = อัตราขยายของโซ่แต่ละข้อ (อนุพันธ์ของข้อนั้น)", W / 2, by + 8);
      }
      c.textBaseline = "alphabetic";
    }
    function drawPlot() {
      var v = vals(w), wb = ball === null ? w : ball, Lb = Lf(wb), m = 2 * (wb * X - Y) * X;
      PL.clear();
      PL.curve(Lf, C.grape, 2.8);
      PL.curve(function (t) { return Lb + m * (t - wb); }, C.mint, 2, [6, 4], wb - 1.1, wb + 1.1);
      for (var k = 1; k < path.length; k++) PL.dot(path[k - 1], Lf(path[k - 1]), C.coral, true, 3.5);
      PL.dot(wb, Lb, C.coral, false, 8);
      PL.text("L(w)", wr[0] + 0.5, Lmax * 0.93, C.grape, "left");
      PL.text((cv2.clientWidth < 520 ? "ความชัน = " : "เส้นสัมผัส: ความชัน = dL/dw = ") + fmt(m, 2), wr[1] - 0.05, Lmax * 0.93, C.mint, "right");
      PL.text("w →", wr[1] - 0.05, Lmax * 0.05, C.mute, "right");
      PL.done();
      var g = v.g, s = "<span>w = " + fmt(w, 3) + "</span><span>ŷ = " + fmt(X, 3) + "w = " + fmt(v.yh, 3) + "</span>" +
        "<span>e = ŷ − " + fmt(Y, 3) + " = " + fmt(v.e, 3) + '</span><span class="hot">L = e² = ' + fmt(v.L, 4) + "</span>" +
        "<span>dL/dw = 2e · 1 · " + fmt(X, 3) + " = " + fmt(g, 3) + "</span>";
      if (mode === "fwd" && prog >= 3) s += "<span>ΔL ÷ Δw = " + fmt(v.dL / DW, 3) + " ≈ dL/dw</span>";
      s += Math.abs(g) < 0.02 ? '<span class="pos">dL/dw ≈ 0 → อยู่ก้นหลุมแล้ว (loss ต่ำสุด) ไม่ต้องปรับอีก</span>'
         : g < 0 ? '<span class="pos">dL/dw ติดลบ → เพิ่ม w แล้ว loss ลด</span>' : '<span class="neg">dL/dw เป็นบวก → ต้องลด w</span>';
      u.out.innerHTML = s;
    }
    function draw() { drawChain(); drawPlot(); }
    function run(m) {
      cancelAnimationFrame(raf); mode = m; ball = null;
      if (reduce) { prog = 3; draw(); return; }
      var t0 = performance.now(); prog = 0;
      (function tick(now) {
        prog = Math.min(3, (now - t0) / 650); draw();
        if (prog < 3) raf = requestAnimationFrame(tick);
      })(t0);
    }
    function stepOnce() {
      cancelAnimationFrame(raf);
      var from = w, to = w - lr * vals(w).g;
      to = Math.max(wr[0], Math.min(wr[1], to));
      w = to; path.push(to); r.value = to; mode = null; prog = 3;
      if (reduce) { ball = null; draw(); return; }
      var t0 = performance.now();
      (function tick(now) {
        var f = Math.min(1, (now - t0) / 450); ball = from + (to - from) * (1 - Math.pow(1 - f, 3)); draw();
        if (f < 1) raf = requestAnimationFrame(tick); else { ball = null; draw(); }
      })(t0);
    }
    function reset() { cancelAnimationFrame(raf); w = w0; path = [w0]; r.value = w0; mode = null; prog = 3; ball = null; draw(); }
    r.addEventListener("input", function () { w = parseFloat(r.value); path = [w]; ball = null; draw(); });
    bF.addEventListener("click", function () { run("fwd"); });
    bB.addEventListener("click", function () { run("bwd"); });
    bS.addEventListener("click", stepOnce); b0.addEventListener("click", reset);
    onResize(draw); reset();
  }

  var W = { approach: approach, secant: secant, tangent: tangent, riemann: riemann, playground: playground,
    bisection: bisection, gradient: gradient, jump: jump, stats: stats, feedback: feedback, faq: faq, zorg: zorg, train: train, guess: guess, chainai: chainai };
  function init() {
    document.querySelectorAll(".widget[data-w]").forEach(function (box) {
      try { W[box.dataset.w](box); } catch (e) { box.innerHTML = '<div class="widget-body">⚠ widget error: ' + e.message + "</div>"; }
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
