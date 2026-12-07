/* 吉他：按乐理自动生成可弹指法 + 指板 / 和弦图渲染 */
(function (G) {
  'use strict';
  const CA = (G.CA = G.CA || {});

  // 界面文字；没有加载 i18n.js 时（如 Node 测试）直接返回键名
  const tr = (k, p) => (CA.I18N ? CA.I18N.t(k, p) : k);

  const TUNING = [40, 45, 50, 55, 59, 64]; // 6 弦 → 1 弦（E A D G B E）
  const MAX_FRET = 15;
  const cache = new Map();

  function voicings(chord) {
    if (!cache.has(chord.id)) cache.set(chord.id, compute(chord));
    return cache.get(chord.id);
  }

  // 枚举一个和弦在指板上所有“弹得出来”的按法
  // stages: [{ span: 把位跨几品, omit5: 是否允许省略纯五度 }]
  function candidates(chord, loMax, stages, found) {
    const tones = chord.tones;
    const n = tones.length;
    const pcTone = new Map();
    tones.forEach((x) => pcTone.set(x.pc, x));
    const bassPc = chord.bassPc;
    const bassOnly = !pcTone.has(bassPc); // 低音不是和弦音（如 C/D）
    const slash = bassPc !== chord.rootPc;
    const maxStrings = chord.type.maxStrings;
    const power = maxStrings <= 3;
    const minStrings = n <= 2 ? 2 : n === 3 ? 3 : 4;
    const p5 = tones.find((x) => x.token === '5');
    found = found || new Map();

    const ok = (pc) => pcTone.has(pc) || pc === bassPc;

    function evaluate(frets, required, minDistinct) {
      const played = [];
      for (let s = 0; s < 6; s++) if (frets[s] >= 0) played.push(s);
      const cnt = played.length;
      if (cnt < minStrings || cnt > maxStrings) return null;
      const a = played[0];
      const b = played[cnt - 1];
      const internal = b - a + 1 - cnt;
      if (internal > (power ? 0 : 1)) return null;
      if (a > 2) return null;
      if (!power && 5 - b > 2) return null;
      if ((TUNING[a] + frets[a]) % 12 !== bassPc) return null;

      const present = new Set();
      let prev = -1;
      for (const s of played) {
        const midi = TUNING[s] + frets[s];
        if (midi <= prev) return null; // 音高必须逐弦上行，排除同度和倒置的怪按法
        prev = midi;
        const pc = midi % 12;
        if (bassOnly && pc === bassPc) {
          if (s !== a) return null;
          continue;
        }
        present.add(pc);
      }
      for (const pc of required) if (!present.has(pc)) return null;
      if (present.size < minDistinct) return null;

      // —— 可弹性：估算需要的手指数 ——
      const fretted = played.filter((s) => frets[s] > 0);
      const hasOpen = fretted.length < cnt;
      let fingers = 0;
      let split = false; // 最低品上有两个以上的音却无法横按（中间夹着空弦）
      let barre = null;
      let minF = 0;
      let maxF = 0;
      let mini = 0;
      if (fretted.length) {
        minF = 99;
        for (const s of fretted) { if (frets[s] < minF) minF = frets[s]; if (frets[s] > maxF) maxF = frets[s]; }
        if (hasOpen && maxF > 5) return null; // 空弦只和低把位搭配
        const atMin = fretted.filter((s) => frets[s] === minF);
        const rest = fretted.filter((s) => frets[s] > minF);
        let barreOK = false;
        if (atMin.length >= 2) {
          barreOK = true;
          for (let s = atMin[0]; s <= atMin[atMin.length - 1]; s++) if (frets[s] === 0) barreOK = false;
        }
        // 无名指小横按：相邻弦同品、更高音的弦不在更低的品上，
        // 并且要么紧邻食指的下一品，要么除食指外只剩这一个横按
        let run = 1;
        let best = 1;
        for (let i = 1; i <= rest.length; i++) {
          if (i < rest.length && rest[i] === rest[i - 1] + 1 && frets[rest[i]] === frets[rest[i - 1]]) {
            run++;
          } else {
            const end = rest[i - 1];
            const f = frets[end];
            let free = true;
            for (let s = end + 1; s < 6; s++) if (frets[s] >= 0 && frets[s] < f) free = false;
            if (free && (f === minF + 1 || run === rest.length) && run > best) best = run;
            run = 1;
          }
        }
        split = atMin.length >= 2 && !barreOK && atMin[atMin.length - 1] - atMin[0] >= 3;
        const idx = barreOK ? 1 : atMin.length;
        const plain = idx + rest.length;
        const withMini = plain - (best - 1);
        if (best >= 2 && withMini <= 3) { fingers = withMini; mini = best; }
        else fingers = plain;
        if (fingers > 4) return null;
        if (barreOK && (!hasOpen || atMin.length + rest.length > 4)) {
          barre = { fret: minF, from: atMin[0], to: atMin[atMin.length - 1] };
        }
      }
      const span = fretted.length ? maxF - minF : 0;

      const omitted = [];
      for (const x of tones) if (!present.has(x.pc)) omitted.push(x.token);
      let q = cnt * 6;
      if (internal) q -= a === 0 && frets[1] < 0 ? 5 : 10; // 6 弦根音 + 闷 5 弦是常见的爵士按法
      if (!power) q -= (5 - b) * 4;
      q -= fingers * 1.5;
      q -= span + (span >= 4 ? 8 : 0);
      for (const x of tones) if (!present.has(x.pc)) q -= x.optional ? 3 : x.token === '5' ? 2.5 : 4;
      if (barre) q -= 2;
      if (split) q -= 3;
      if (mini) q -= 2 + 2 * Math.max(0, mini - 3);
      if (power && cnt === 3) q += 4;
      let score = q - minF * 2;
      if (hasOpen) score += maxF <= 3 ? 5 : -5;

      return {
        frets: frets.slice(),
        key: frets.join(','),
        base: minF,
        maxFret: maxF,
        fingers, barre, span, omitted, hasOpen,
        first: a,
        shape: null,
        q, score,
      };
    }

    for (const st of stages) {
      const rootOptional = slash && n >= 4;
      const omit5 = st.omit5 && p5 && !p5.optional && n >= 4;
      const required = tones
        .filter((x) => !x.optional && !(omit5 && x.token === '5') && !(rootOptional && x.token === '1'))
        .map((x) => x.pc);
      const minDistinct = Math.max(required.length, Math.min(n, 4) - (omit5 ? 1 : 0) - (rootOptional ? 1 : 0));
      const seen = new Set();
      for (let lo = 1; lo <= loMax; lo++) {
        const hi = Math.min(lo + st.span - 1, MAX_FRET);
        const openOK = lo <= 2;
        const opts = TUNING.map((open) => {
          const o = [-1];
          if (openOK && ok(open % 12)) o.push(0);
          for (let f = lo; f <= hi; f++) if (ok((open + f) % 12)) o.push(f);
          return o;
        });
        const frets = [0, 0, 0, 0, 0, 0];
        (function rec(s) {
          if (s === 6) {
            const key = frets.join(',');
            if (seen.has(key) || found.has(key)) return;
            seen.add(key);
            const v = evaluate(frets, required, minDistinct);
            if (v) found.set(key, v);
            return;
          }
          const o = opts[s];
          for (let i = 0; i < o.length; i++) { frets[s] = o[i]; rec(s + 1); }
        })(0);
      }
    }
    return found;
  }

  // CAGED 思路：E / A / D 根音的开放按法整体平移，就是最常用的可移动把位；
  // 再加上 C 型的封闭按法（5 弦 3 品根音、不含空弦），如 C9 的 ×32333。
  const ANCHORS = [
    { tag: 'E', root: 'E', string: 0, fret: 0, bonus: 6 },
    { tag: 'A', root: 'A', string: 1, fret: 0, bonus: 6 },
    { tag: 'D', root: 'D', string: 2, fret: 0, bonus: 3 },
    { tag: 'C', root: 'C', string: 1, fret: 3, bonus: 4 },
  ];
  const tplCache = new Map();
  function template(type, an) {
    const k = type.id + '|' + an.tag;
    if (tplCache.has(k)) return tplCache.get(k);
    const chord = CA.Theory.buildChord(an.root, type.id);
    const closed = an.fret > 0;
    const stages = closed
      ? [{ span: 4, omit5: false }, { span: 4, omit5: true }]
      : [{ span: 3, omit5: false }, { span: 3, omit5: true }];
    const found = candidates(chord, closed ? 2 : 1, stages);
    let best = null;
    found.forEach((v) => {
      if (v.first !== an.string || v.frets[an.string] !== an.fret) return;
      if (closed && (v.hasOpen || v.base < 2)) return;
      if (!best || (closed ? v.q > best.q : v.score > best.score)) best = v;
    });
    tplCache.set(k, best);
    return best;
  }

  function compute(chord) {
    const n = chord.tones.length;
    const slash = chord.bassPc !== chord.rootPc;
    const found = candidates(chord, 12, [{ span: 4, omit5: false }, { span: 4, omit5: true }]);

    if (!slash) {
      for (const an of ANCHORS) {
        const tpl = template(chord.type, an);
        if (!tpl) continue;
        const d = (chord.rootPc - CA.Theory.notePc(an.root) + 12) % 12;
        for (const dd of [d - 12, d, d + 12]) {
          if (tpl.frets.some((f) => f > 0 && f + dd < 1)) continue;
          if (dd < 0 && tpl.frets.some((f) => f === 0)) continue;
          const v = found.get(tpl.frets.map((f) => (f < 0 ? -1 : f + dd)).join(','));
          if (!v || v.shape) continue;
          v.score += an.bonus;
          v.shape = dd === 0 && an.fret === 0 ? 'open' : an.tag;
        }
      }
    }

    // 只是把某个开放和弦去掉低音弦的“截短版”没有收录价值
    const list0 = Array.from(found.values());
    const truncated = new Set();
    for (const u of list0) {
      if (!u.hasOpen) continue;
      for (let cut = u.first + 1; cut <= 2; cut++) {
        const f = u.frets.map((x, s) => (s < cut ? -1 : x));
        const v = found.get(f.join(','));
        if (v) truncated.add(v);
      }
    }

    // 把位分区：开放 / 低把位为 0 区，其后每两品一区
    const region = (v) => (v.hasOpen || v.base <= 2 ? 0 : Math.ceil(v.base / 2));
    function subsetOf(v, u) {
      if (v === u || v.first !== u.first) return false;
      for (let s = 0; s < 6; s++) if (v.frets[s] !== u.frets[s] && v.frets[s] !== -1) return false;
      return true;
    }
    function distance(v, u) {
      let d = 0;
      for (let s = 0; s < 6; s++) if (v.frets[s] !== u.frets[s]) d++;
      return d;
    }
    // 每个把位分区、每根低音弦各取最好的一个，再补充少量相近的变体
    function pick(floor) {
      const list = list0.length === found.size ? list0 : Array.from(found.values());
      list.sort((x, y) => y.score - x.score);
      let qBest = -99;
      for (const v of list) if (v.q > qBest) qBest = v.q;
      const acc = [];
      const lead = {};
      const count = {};
      const clash = (v, g) => acc.some((u) => subsetOf(v, u) || (distance(u, v) <= 1 && region(u) !== g));
      for (const v of list) {
        if (truncated.has(v)) continue;
        if (!v.shape && v.q < qBest - floor) continue;
        const g = region(v);
        const k = g + ':' + v.first;
        if (lead[k] !== undefined || clash(v, g)) continue;
        lead[k] = v.score;
        count[k] = 1;
        acc.push(v);
      }
      for (const v of list) {
        if (acc.length >= 12) break;
        if (acc.includes(v) || truncated.has(v)) continue;
        const g = region(v);
        const k = g + ':' + v.first;
        if (lead[k] === undefined || count[k] >= 2 || v.score < lead[k] - 5 || clash(v, g)) continue;
        count[k]++;
        acc.push(v);
      }
      acc.sort((x, y) => y.score - x.score);
      return acc.slice(0, 12);
    }

    let picked = pick(16);
    if (picked.length < 5) picked = pick(22);
    if (picked.length < 5) {
      candidates(chord, 12, [{ span: 5, omit5: n >= 4 }], found);
      picked = pick(22);
    }
    if (picked.length < 4) picked = pick(40);
    const best = picked[0] || null;
    picked.sort((x, y) => (x.hasOpen ? 0 : x.base) - (y.hasOpen ? 0 : y.base) || y.score - x.score);
    picked.forEach((v) => (v.best = v === best));
    return picked;
  }

  /* ---------- 指板渲染 ---------- */

  const FB = { W: 1100, H: 274, NUT: 78, END: 1088, TOP: 14, BOT: 238, OPEN_X: 40 };
  const STRING_W = [3.6, 3.0, 2.4, 1.7, 1.35, 1.1];

  function fretX(k) {
    const lg = (1 - Math.pow(2, -k / 12)) / (1 - Math.pow(2, -MAX_FRET / 12));
    return FB.NUT + (FB.END - FB.NUT) * (0.55 * lg + 0.45 * (k / MAX_FRET));
  }
  function noteX(f) {
    if (f === 0) return FB.OPEN_X;
    return fretX(f - 1) + (fretX(f) - fretX(f - 1)) * 0.56;
  }
  function stringY(s) {
    return 36 + (5 - s) * 36;
  }

  function toneLabel(tone, mode) {
    return mode === 'name' ? CA.Theory.prettyNote(tone.name) : tone.label;
  }
  function labelSize(txt, base) {
    return txt.length >= 3 ? base * 0.7 : txt.length === 2 ? base * 0.86 : base;
  }

  function renderFretboard(chord, voicing, opt) {
    const { W, H, NUT, TOP, BOT } = FB;
    const mode = opt.label;
    const pcTone = new Map();
    if (chord) chord.tones.forEach((x) => pcTone.set(x.pc, x));
    const picking = !!opt.pick; // 点选模式：每个品格都可以点，用来按音识别和弦
    const aria = picking ? tr('fb.pickAria') : tr('fb.aria', { chord: chord.pretty });
    let h = `<svg class="fb-svg${picking ? ' picking' : ''}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${aria}">`;
    h += `<defs>
      <linearGradient id="fbWood" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ecd09a"/><stop offset=".5" stop-color="#e0bd80"/><stop offset="1" stop-color="#cfa568"/>
      </linearGradient>
      <linearGradient id="fbHead" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#f1dbae"/><stop offset="1" stop-color="#d9b780"/>
      </linearGradient>
      <linearGradient id="fbFret" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#77716a"/><stop offset=".35" stop-color="#f4f2ee"/><stop offset=".6" stop-color="#cfcac2"/><stop offset="1" stop-color="#6b655e"/>
      </linearGradient>
      <linearGradient id="fbNut" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#d8cdb8"/>
      </linearGradient>
      <linearGradient id="fbSteel" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#b9bcc4"/><stop offset="1" stop-color="#6d7078"/>
      </linearGradient>
      <linearGradient id="fbWound" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#f3e3c4"/><stop offset=".5" stop-color="#a98f68"/><stop offset="1" stop-color="#5d4c33"/>
      </linearGradient>
      <linearGradient id="fbShade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".12" stop-color="#fff" stop-opacity="0"/>
        <stop offset=".85" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/>
      </linearGradient>
      <radialGradient id="gRoot" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ff8a66"/><stop offset="1" stop-color="#d9261a"/></radialGradient>
      <radialGradient id="gChord" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffdc6b"/><stop offset="1" stop-color="#f09a06"/></radialGradient>
      <radialGradient id="gColor" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#7fd0ff"/><stop offset="1" stop-color="#1583de"/></radialGradient>
      <radialGradient id="gBass" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#d9d4cc"/><stop offset="1" stop-color="#8d8579"/></radialGradient>
      <filter id="fbGrain" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.003 0.19" numOctaves="3" seed="11"/>
        <feColorMatrix type="matrix" values="0 0 0 0 0.42  0 0 0 0 0.25  0 0 0 0 0.08  0 0 0 -1.5 1.02"/>
      </filter>
      <filter id="fbGlow" x="-60%" y="-60%" width="220%" height="220%">
        <feDropShadow dx="0" dy="1.5" stdDeviation="2.2" flood-color="#2a1400" flood-opacity=".55"/>
      </filter>
      <clipPath id="fbClip"><rect x="0" y="${TOP}" width="${W}" height="${BOT - TOP}" rx="14"/></clipPath>
    </defs>`;

    h += `<g clip-path="url(#fbClip)">`;
    h += `<rect x="0" y="${TOP}" width="${W}" height="${BOT - TOP}" fill="url(#fbWood)"/>`;
    h += `<rect x="0" y="${TOP}" width="${W}" height="${BOT - TOP}" filter="url(#fbGrain)" opacity=".34"/>`;
    h += `<rect x="0" y="${TOP}" width="${NUT - 8}" height="${BOT - TOP}" fill="url(#fbHead)" opacity=".85"/>`;
    // 品记
    const midY = (TOP + BOT) / 2;
    for (const f of [3, 5, 7, 9, 15]) {
      const x = (fretX(f - 1) + fretX(f)) / 2;
      h += `<circle cx="${x.toFixed(1)}" cy="${midY}" r="8.5" fill="#4a3320" opacity=".8"/>`;
    }
    {
      const x = (fretX(11) + fretX(12)) / 2;
      h += `<circle cx="${x.toFixed(1)}" cy="${stringY(4) + 18}" r="8.5" fill="#4a3320" opacity=".8"/>`;
      h += `<circle cx="${x.toFixed(1)}" cy="${stringY(1) - 18}" r="8.5" fill="#4a3320" opacity=".8"/>`;
    }
    // 品丝
    for (let f = 1; f <= MAX_FRET; f++) {
      const x = fretX(f);
      h += `<rect x="${(x - 1).toFixed(1)}" y="${TOP}" width="7" height="${BOT - TOP}" fill="#000" opacity=".16"/>`;
      h += `<rect x="${(x - 3).toFixed(1)}" y="${TOP}" width="6" height="${BOT - TOP}" rx="2" fill="url(#fbFret)"/>`;
    }
    // 弦枕
    h += `<rect x="${NUT - 8}" y="${TOP}" width="10" height="${BOT - TOP}" fill="url(#fbNut)"/>`;
    h += `<rect x="${NUT + 2}" y="${TOP}" width="4" height="${BOT - TOP}" fill="#000" opacity=".18"/>`;
    h += `<rect x="0" y="${TOP}" width="${W}" height="${BOT - TOP}" fill="url(#fbShade)"/>`;
    // 弦
    for (let s = 0; s < 6; s++) {
      const y = stringY(s);
      const w = STRING_W[s];
      const muted = voicing && voicing.frets[s] < 0;
      h += `<g class="fb-string${muted ? ' muted' : ''}" data-s="${s}">`;
      h += `<line x1="0" x2="${W}" y1="${y + w * 0.9 + 1.5}" y2="${y + w * 0.9 + 1.5}" stroke="#2a1806" stroke-opacity=".3" stroke-width="${w}"/>`;
      h += `<rect x="0" y="${(y - w / 2).toFixed(2)}" width="${W}" height="${w}" fill="url(#${s < 3 ? 'fbWound' : 'fbSteel'})"/>`;
      h += `</g>`;
    }
    h += `</g>`;

    // 品格数字
    for (let f = 1; f <= MAX_FRET; f++) {
      const x = (fretX(f - 1) + fretX(f)) / 2;
      const strong = [3, 5, 7, 9, 12, 15].includes(f);
      h += `<text class="fb-num${strong ? ' strong' : ''}" x="${x.toFixed(1)}" y="${H - 12}">${f}</text>`;
    }

    // 点选模式下，每根弦的每一品（含空弦）都是一个可点击的格子
    if (picking) {
      h += `<g class="fb-cells">`;
      for (let s = 0; s < 6; s++) {
        for (let f = 0; f <= MAX_FRET; f++) {
          const x0 = f === 0 ? 0 : fretX(f - 1) + 3;
          const x1 = f === 0 ? NUT - 8 : fretX(f) - 3;
          h += `<g class="fb-cell" data-s="${s}" data-f="${f}">` +
            `<rect x="${x0.toFixed(1)}" y="${stringY(s) - 18}" width="${(x1 - x0).toFixed(1)}" height="36" fill="transparent"/>` +
            `<circle class="fb-cell-dot" cx="${noteX(f).toFixed(1)}" cy="${stringY(s)}" r="11.5"/></g>`;
        }
      }
      h += `</g>`;
    }

    // 音点：先画淡色的全部和弦音，再画当前指法
    const active = [];
    const ghosts = [];
    for (let s = 0; s < 6; s++) {
      for (let f = 0; f <= MAX_FRET; f++) {
        const pc = (TUNING[s] + f) % 12;
        const isActive = voicing && voicing.frets[s] === f;
        let tone = pcTone.get(pc);
        if (!tone && isActive && chord && pc === chord.bassPc) {
          tone = { role: 'bass', label: tr('bass.dot'), name: chord.bass, token: 'bass' };
        }
        if (!tone && isActive && picking) {
          const nm = CA.Theory.PC_PREFERRED[pc];
          tone = { role: 'pick', label: CA.Theory.prettyNote(nm), name: nm, token: 'pick' };
        }
        if (!tone) continue;
        if (!isActive && f === 0 && voicing && voicing.frets[s] < 0) continue; // 这里要画闷音的 ×
        (isActive ? active : ghosts).push({ s, f, tone });
      }
    }
    const dot = (d, cls, r, i) => {
      const txt = toneLabel(d.tone, mode);
      const fs = labelSize(txt, cls === 'active' ? 15 : 11.5).toFixed(1);
      const still = picking && opt.fresh !== d.s + ':' + d.f ? ' still' : '';
      return `<g class="fb-dot ${cls}${still} role-${d.tone.role}" data-s="${d.s}" data-f="${d.f}" transform="translate(${noteX(d.f).toFixed(1)},${stringY(d.s)})">` +
        `<g class="fb-dot-in" style="animation-delay:${(i * 0.035).toFixed(3)}s">` +
        (cls === 'active' ? `<circle class="ring" r="${r + 4.5}"/>` : '') +
        `<circle class="body" r="${r}"/>` +
        `<text font-size="${fs}" dy=".36em">${txt}</text></g></g>`;
    };
    if (opt.showAll) {
      h += `<g class="fb-ghosts">`;
      ghosts.forEach((d) => { h += dot(d, 'ghost', 10, 0); });
      h += `</g>`;
    }
    h += `<g class="fb-actives" filter="url(#fbGlow)">`;
    active.forEach((d, i) => { h += dot(d, 'active', 13.5, i); });
    h += `</g>`;
    if (voicing) {
      for (let s = 0; s < 6; s++) {
        if (voicing.frets[s] < 0) {
          h += `<text class="fb-mute" x="${FB.OPEN_X}" y="${stringY(s)}" dy=".36em">×</text>`;
        }
      }
    }
    h += `</svg>`;
    return h;
  }

  /* ---------- 和弦图（竖向小方格图） ---------- */

  function renderChordBox(chord, v, mode) {
    const x0 = 36, dx = 17, y0 = 36, dy = 23, rows = 5;
    const W = 140, H = 164;
    const pcTone = new Map();
    chord.tones.forEach((x) => pcTone.set(x.pc, x));
    const base = v.maxFret <= rows ? 1 : v.base;
    let h = `<svg class="cb-svg" viewBox="0 0 ${W} ${H}" aria-hidden="true">`;
    for (let j = 0; j <= rows; j++) {
      h += `<line class="cb-line" x1="${x0}" x2="${x0 + 5 * dx}" y1="${y0 + j * dy}" y2="${y0 + j * dy}"/>`;
    }
    for (let s = 0; s < 6; s++) {
      h += `<line class="cb-line" x1="${x0 + s * dx}" x2="${x0 + s * dx}" y1="${y0}" y2="${y0 + rows * dy}"/>`;
    }
    if (base === 1) h += `<rect class="cb-nut" x="${x0 - 1}" y="${y0 - 4}" width="${5 * dx + 2}" height="5" rx="1.5"/>`;
    else h += `<text class="cb-base" x="${x0 - 9}" y="${y0 + dy / 2}" dy=".36em">${tr('cb.base', { n: base })}</text>`;
    if (v.barre) {
      const y = y0 + (v.barre.fret - base + 0.5) * dy;
      h += `<rect class="cb-barre" x="${x0 + v.barre.from * dx - 7}" y="${y - 7}" width="${(v.barre.to - v.barre.from) * dx + 14}" height="14" rx="7"/>`;
    }
    for (let s = 0; s < 6; s++) {
      const f = v.frets[s];
      const x = x0 + s * dx;
      if (f < 0) {
        h += `<text class="cb-x" x="${x}" y="${y0 - 14}" dy=".36em">×</text>`;
        continue;
      }
      const pc = (TUNING[s] + f) % 12;
      const tone = pcTone.get(pc) || { role: 'bass', label: tr('bass.dot'), name: chord.bass || '' };
      if (f === 0) {
        h += `<circle class="cb-open role-${tone.role}" cx="${x}" cy="${y0 - 14}" r="5"/>`;
        continue;
      }
      const y = y0 + (f - base + 0.5) * dy;
      const txt = toneLabel(tone, mode);
      h += `<circle class="cb-dot role-${tone.role}" cx="${x}" cy="${y}" r="7.8"/>`;
      h += `<text class="cb-t role-${tone.role}" x="${x}" y="${y}" dy=".36em" font-size="${labelSize(txt, 9.5).toFixed(1)}">${txt}</text>`;
    }
    h += `</svg>`;
    return h;
  }

  // 把用户自己点出来的按法包装成一条指法记录，好和生成的指法并排展示
  function customVoicing(chord, frets) {
    const fretted = frets.filter((f) => f > 0);
    const present = new Set();
    frets.forEach((f, s) => { if (f >= 0) present.add((TUNING[s] + f) % 12); });
    return {
      frets: frets.slice(),
      key: frets.join(','),
      base: fretted.length ? Math.min.apply(null, fretted) : 0,
      maxFret: fretted.length ? Math.max.apply(null, fretted) : 0,
      fingers: 0, barre: null, span: 0,
      omitted: chord.tones.filter((x) => !present.has(x.pc)).map((x) => x.token),
      hasOpen: frets.some((f) => f === 0),
      first: frets.findIndex((f) => f >= 0),
      shape: null, q: 0, score: 0, best: false, custom: true,
    };
  }

  function fretString(v) {
    const wide = v.frets.some((f) => f >= 10);
    return v.frets.map((f) => (f < 0 ? '×' : f)).join(wide ? '·' : '');
  }

  CA.Guitar = { TUNING, MAX_FRET, voicings, renderFretboard, renderChordBox, fretString, customVoicing };
})(typeof window !== 'undefined' ? window : globalThis);
