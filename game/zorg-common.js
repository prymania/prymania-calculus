// ============================================================
//  เกมทายชาวซอร์ก — โค้ดที่ใช้ร่วมกันระหว่าง host.html และ play.html
//  * ZORG.TRAIN / ZORG.TEST : ลักษณะของรูป (ไม่มีเฉลย — เฉลยอยู่ในฐานข้อมูล)
//  * ZORG.svg(item)         : วาดเอเลี่ยนเป็น SVG
//  * ZORG.api(cfg)          : ตัวเชื่อม Supabase หรือโหมดซ้อม (?demo=1)
// ============================================================
(function () {
  "use strict";
  var COL = { g: ["#7BD389", "#3E9E57"], p: ["#B9A3FF", "#6E55D6"], o: ["#FFBE7A", "#D9822B"] };

  // [จำนวนตา, สี, จำนวนหนวด]  — ลำดับต้องตรงกับ answers_train / answers_test ใน supabase-schema.sql
  var TRAIN = [[3, "g", 2], [1, "o", 0], [4, "g", 2], [3, "g", 1], [2, "p", 1],
               [2, "o", 0], [5, "p", 2], [1, "g", 0], [2, "g", 2], [3, "o", 1]];
  var TEST = [[1, "g", 2], [4, "o", 0], [3, "p", 0], [2, "g", 1], [2, "p", 2], [5, "o", 1]];

  function svg(c) {
    var e = c[0], col = COL[c[1]], ant = c[2], s = '<svg viewBox="0 0 120 120" class="zorg-svg" role="img" aria-label="เอเลี่ยน">';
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
  function item(phase, i) { return (phase === "test" ? TEST : TRAIN)[i]; }

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function qs(name) { return new URLSearchParams(location.search).get(name); }

  // ------------------------------------------------------------
  //  ตัวเชื่อม Supabase (เรียกฟังก์ชัน RPC ผ่าน REST — ไม่เปิด websocket)
  // ------------------------------------------------------------
  function supa(cfg) {
    var base = cfg.SUPABASE_URL.trim().replace(/\/+$/, "").replace(/\/rest\/v1$/, "") + "/rest/v1/rpc/"   /* รับได้ทั้ง URL เปล่า และแบบที่ลงท้าย /rest/v1/ */, key = cfg.SUPABASE_KEY;
    // คีย์แบบใหม่ (sb_publishable_...) ส่งใน apikey อย่างเดียว · คีย์ anon แบบเก่า (JWT "eyJ...") ต้องส่ง Authorization ด้วย
    var headers = { "Content-Type": "application/json", apikey: key };
    if (/^eyJ/.test(key)) headers.Authorization = "Bearer " + key;
    function rpc(fn, args) {
      return fetch(base + fn, {
        method: "POST",
        headers: headers,
        body: JSON.stringify(args || {})
      }).then(function (res) {
        return res.json().catch(function () { return null; }).then(function (j) {
          if (!res.ok) throw new Error((j && (j.message || j.hint)) || ("HTTP " + res.status));
          return j;
        });
      });
    }
    return {
      demo: false,
      join: function (room, nick) { return rpc("zorg_join", { p_room: room, p_nick: nick }).then(function (r) { return r[0]; }); },
      state: function (room) { return rpc("zorg_state", { p_room: room }); },
      vote: function (room, pl, phase, i, ans) { return rpc("zorg_vote", { p_room: room, p_player: pl.player_id, p_token: pl.token, p_phase: phase, p_item: i, p_answer: ans }); },
      me: function (room, pl) { return rpc("zorg_me", { p_room: room, p_player: pl.player_id, p_token: pl.token }); },
      hostCheck: function (room, key) { return rpc("zorg_host_check", { p_room: room, p_key: key }); },
      hostSet: function (room, key, s) { return rpc("zorg_host_set", { p_room: room, p_key: key, p_phase: s.phase, p_idx: s.idx, p_open: s.is_open, p_revealed: s.revealed }); },
      tally: function (room, key) { return rpc("zorg_host_tally", { p_room: room, p_key: key }); },
      leaderboard: function (room, key, n) { return rpc("zorg_host_leaderboard", { p_room: room, p_key: key, p_n: n || 10 }); },
      reset: function (room, key) { return rpc("zorg_host_reset", { p_room: room, p_key: key }); }
    };
  }

  // ------------------------------------------------------------
  //  โหมดซ้อม (?demo=1): จำลองฐานข้อมูลใน localStorage ของเบราว์เซอร์นี้
  //  เปิด host.html?demo=1 กับ play.html?demo=1 หลายแท็บในเครื่องเดียวกันได้
  //  มีปุ่ม "เพิ่มบอท" ฝั่งอาจารย์ ไว้จำลองนิสิตหลายสิบคน
  // ------------------------------------------------------------
  function demo() {
    var KEY = "zorg-demo-db", A_TRAIN = [1, 0, 1, 1, 0, 0, 1, 0, 0, 1], A_TEST = [0, 1, 1, 0, 0, 1];
    function load() {
      try { var d = JSON.parse(localStorage.getItem(KEY)); if (d) return d; } catch (e) { /* ว่าง */ }
      return { phase: "lobby", idx: 0, is_open: false, revealed: false, players: [], votes: [], t: Date.now() };
    }
    function save(d) { d.t = Date.now(); localStorage.setItem(KEY, JSON.stringify(d)); }
    function ok(v) { return Promise.resolve(JSON.parse(JSON.stringify(v))); }
    function ans(ph, i) { return (ph === "train" ? A_TRAIN : A_TEST)[i]; }
    function revealed(d, ph, i) {
      if (ph === "train") return d.phase === "test" || d.phase === "done" || (d.phase === "train" && (i < d.idx || (i === d.idx && d.revealed)));
      return d.phase === "done";
    }
    function stateOf(d) {
      return { phase: d.phase, idx: d.idx, is_open: d.is_open, revealed: d.revealed, n_train: 10, n_test: 6,
        players: d.players.length, answer: d.phase === "train" && d.revealed ? ans("train", d.idx) : null, updated_at: d.t };
    }
    function scoreOf(d, pid, onlyRevealed) {
      return d.votes.filter(function (v) { return v.p === pid && (!onlyRevealed || revealed(d, v.ph, v.i)) && v.a === ans(v.ph, v.i); }).length;
    }
    var api = {
      demo: true,
      join: function (room, nick) {
        var d = load(), p = { id: "p" + Math.random().toString(36).slice(2), token: "t" + Math.random().toString(36).slice(2), nick: String(nick).trim().slice(0, 20), at: Date.now() + Math.random() };
        d.players.push(p); save(d); return ok({ player_id: p.id, token: p.token });
      },
      state: function () { return ok(stateOf(load())); },
      vote: function (room, pl, ph, i, a) {
        var d = load(), p = d.players.filter(function (x) { return x.id === pl.player_id && x.token === pl.token; })[0];
        if (!p) return ok("not_player");
        if (d.phase !== ph || d.idx !== i || !d.is_open) return ok("closed");
        if (!d.votes.some(function (v) { return v.p === p.id && v.ph === ph && v.i === i; })) d.votes.push({ p: p.id, ph: ph, i: i, a: a });
        save(d); return ok("ok");
      },
      me: function (room, pl) {
        var d = load(), p = d.players.filter(function (x) { return x.id === pl.player_id && x.token === pl.token; })[0];
        if (!p) return ok({ ok: false });
        var v = d.votes.filter(function (x) { return x.p === p.id && x.ph === d.phase && x.i === d.idx; })[0];
        var s = scoreOf(d, p.id, true), rank = null;
        if (d.phase === "done") rank = 1 + d.players.filter(function (q) { return scoreOf(d, q.id, false) > s; }).length;
        return ok({ ok: true, nickname: p.nick, my_answer: v ? v.a : null,
          correct: v && revealed(d, d.phase, d.idx) ? v.a === ans(d.phase, d.idx) : null, score: s, rank: rank });
      },
      hostCheck: function () { return ok(true); },
      hostSet: function (room, key, s) { var d = load(); d.phase = s.phase; d.idx = s.idx; d.is_open = s.is_open; d.revealed = s.revealed; save(d); return ok(stateOf(d)); },
      tally: function () {
        var d = load(), m = {};
        d.votes.forEach(function (v) { var k = v.ph + ":" + v.i; m[k] = m[k] || { phase: v.ph, item: v.i, yes: 0, n: 0 }; m[k].yes += v.a; m[k].n++; });
        return ok(Object.keys(m).map(function (k) { return m[k]; }));
      },
      leaderboard: function (room, key, n) {
        var d = load();
        return ok(d.players.map(function (p) { return { nickname: p.nick, score: scoreOf(d, p.id, false), answered: d.votes.filter(function (v) { return v.p === p.id; }).length, at: p.at }; })
          .sort(function (a, b) { return b.score - a.score || a.at - b.at; }).slice(0, n || 10));
      },
      reset: function () { var d = load(); d = { phase: "lobby", idx: 0, is_open: false, revealed: false, players: [], votes: [] }; save(d); return ok(stateOf(d)); },
      // บอท: ช่วงแรกเดาสุ่ม แล้วค่อย ๆ เรียนกฎ "ตา ≥ 3" (ให้เห็น loss ลดลงตอนซ้อม — นิสิตจริงอาจไม่เป็นแบบนี้)
      addBots: function (k) {
        var d = load(), names = ["มะม่วง", "ทุเรียน", "ส้มโอ", "ลำไย", "มังคุด", "เงาะ", "ลิ้นจี่", "ขนุน", "ฝรั่ง", "ชมพู่"];
        for (var j = 0; j < k; j++) d.players.push({ id: "b" + Math.random().toString(36).slice(2), token: "x", nick: names[j % 10] + (d.players.length + 1), at: Date.now() + j, bot: true, skill: Math.random() });
        save(d); return ok(d.players.length);
      },
      botsVote: function () {
        var d = load(); if (!d.is_open || (d.phase !== "train" && d.phase !== "test")) return ok(0);
        var it = item(d.phase, d.idx), progress = d.phase === "test" ? 1 : d.idx / 9;
        d.players.forEach(function (p) {
          if (!p.bot || d.votes.some(function (v) { return v.p === p.id && v.ph === d.phase && v.i === d.idx; })) return;
          var learned = Math.random() < 0.05 + 0.9 * progress * (0.6 + 0.4 * p.skill);
          var g = learned ? (it[0] >= 3 ? 1 : 0) : (Math.random() < 0.5 ? 1 : 0);
          d.votes.push({ p: p.id, ph: d.phase, i: d.idx, a: g });
        });
        save(d); return ok(1);
      }
    };
    return api;
  }

  window.ZORG = {
    TRAIN: TRAIN, TEST: TEST, svg: svg, item: item, esc: esc, qs: qs,
    api: function (cfg) {
      if (qs("demo") === "1" || !cfg || !cfg.SUPABASE_URL || /ใส่|YOUR/.test(cfg.SUPABASE_URL)) return demo();
      return supa(cfg);
    }
  };
})();
