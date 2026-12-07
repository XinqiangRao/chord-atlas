/* 钢琴：和弦排列（原位 / 转位）与键盘渲染 */
(function (G) {
  'use strict';
  const CA = (G.CA = G.CA || {});

  const LO = 36; // C2
  const HI = 84; // C6
  const WHITE_PC = [0, 2, 4, 5, 7, 9, 11];
  // 界面文字；没有加载 i18n.js 时（如 Node 测试）直接返回键名
  const tr = (k, p) => (CA.I18N ? CA.I18N.t(k, p) : k);
  const invName = (i) => tr('inv', { i });

  // 返回 { bass: {midi, tone}, notes: [{midi, tone}] }
  function layout(chord, inv) {
    const tones = chord.tones;
    const notes = [];
    if (!inv) {
      // 原位：按三度叠置展开，九、十一、十三音放在高八度
      const maxS = Math.max.apply(null, tones.map((x) => x.semis));
      let r = chord.rootPc <= 6 ? 60 + chord.rootPc : 48 + chord.rootPc;
      if (r + maxS > HI) r -= 12;
      tones.forEach((x) => notes.push({ midi: r + x.semis, tone: x }));
    } else {
      // 转位：先收拢到一个八度内（密集排列），再把低音依次翻到上方
      const closed = tones.slice().sort((a, b) => (a.semis % 12) - (b.semis % 12));
      const rot = closed.slice(inv).concat(closed.slice(0, inv));
      let m = 48 + rot[0].pc;
      if (m < 53) m += 12;
      rot.forEach((x, i) => {
        if (i > 0) {
          m += 1;
          while (m % 12 !== x.pc) m++;
        }
        notes.push({ midi: m, tone: x });
      });
    }
    const bassTone = tones.find((x) => x.pc === chord.bassPc) ||
      { role: 'bass', label: tr('bass.dot'), name: chord.bass, token: 'bass', pc: chord.bassPc };
    return { bass: { midi: 36 + chord.bassPc, tone: bassTone }, notes };
  }

  function inversionCount(chord) {
    return chord.tones.length;
  }
  // 斜杠和弦的低音是和弦音时，对应哪个转位
  function inversionForBass(chord) {
    const closed = chord.tones.slice().sort((a, b) => (a.semis % 12) - (b.semis % 12));
    const i = closed.findIndex((x) => x.pc === chord.bassPc);
    return i < 0 ? 0 : i;
  }
  function inversionBass(chord, inv) {
    const closed = chord.tones.slice().sort((a, b) => (a.semis % 12) - (b.semis % 12));
    return closed[inv] || closed[0];
  }

  function render(chord, lay, mode) {
    const KW = 30, KH = 168, BW = 18, BH = 106, PAD = 1;
    const whites = [];
    for (let m = LO; m <= HI; m++) if (WHITE_PC.includes(m % 12)) whites.push(m);
    const W = whites.length * KW + PAD * 2;
    const H = KH + 30;
    const on = new Map();
    lay.notes.forEach((x) => on.set(x.midi, { tone: x.tone, lh: false }));
    if (!on.has(lay.bass.midi)) on.set(lay.bass.midi, { tone: lay.bass.tone, lh: true });
    const label = (tone) => (mode === 'name' ? CA.Theory.prettyNote(tone.name || '') : tone.label);
    const fsz = (txt, base) => (txt.length >= 3 ? base * 0.68 : txt.length === 2 ? base * 0.85 : base);

    let h = `<svg class="pn-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${tr('piano.aria', { chord: chord.pretty })}">`;
    h += `<defs>
      <linearGradient id="pnWhite" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9e4d8"/><stop offset=".08" stop-color="#fffdf7"/><stop offset=".9" stop-color="#f4efe3"/><stop offset="1" stop-color="#cfc8b8"/></linearGradient>
      <linearGradient id="pnBlack" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3530"/><stop offset=".85" stop-color="#14110e"/><stop offset="1" stop-color="#2b2622"/></linearGradient>
      <linearGradient id="pnW-root" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd9cf"/><stop offset="1" stop-color="#ff8b70"/></linearGradient>
      <linearGradient id="pnW-chord" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0c4"/><stop offset="1" stop-color="#ffcb52"/></linearGradient>
      <linearGradient id="pnW-color" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9efff"/><stop offset="1" stop-color="#7cc4f8"/></linearGradient>
      <linearGradient id="pnW-bass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#efece6"/><stop offset="1" stop-color="#b9b2a5"/></linearGradient>
      <linearGradient id="pnB-root" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b3261a"/><stop offset="1" stop-color="#ef4b32"/></linearGradient>
      <linearGradient id="pnB-chord" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b87608"/><stop offset="1" stop-color="#f6b12c"/></linearGradient>
      <linearGradient id="pnB-color" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1368b4"/><stop offset="1" stop-color="#3aa7f5"/></linearGradient>
      <linearGradient id="pnB-bass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5d574e"/><stop offset="1" stop-color="#8d8579"/></linearGradient>
    </defs>`;
    h += `<rect x="0" y="0" width="${W}" height="5" fill="#6b1d14"/>`;

    // 白键
    whites.forEach((m, i) => {
      const x = PAD + i * KW;
      const st = on.get(m);
      const cls = st ? ` on role-${st.tone.role}${st.lh ? ' lh' : ''}` : '';
      h += `<g class="pn-key white${cls}" data-midi="${m}">`;
      h += `<rect x="${x + 0.6}" y="4" width="${KW - 1.2}" height="${KH - 4}" rx="3.5" fill="url(#${st ? 'pnW-' + st.tone.role : 'pnWhite'})"/>`;
      if (st) {
        const txt = label(st.tone);
        h += `<circle class="pn-dot" cx="${x + KW / 2}" cy="${KH - 22}" r="11"/>`;
        h += `<text class="pn-t" x="${x + KW / 2}" y="${KH - 22}" dy=".36em" font-size="${fsz(txt, 12.5).toFixed(1)}">${txt}</text>`;
      } else if (m % 12 === 0) {
        h += `<text class="pn-oct" x="${x + KW / 2}" y="${KH - 10}">C${m / 12 - 1}</text>`;
      }
      h += `</g>`;
    });
    // 黑键
    whites.forEach((m, i) => {
      const b = m + 1;
      if (b > HI || WHITE_PC.includes(b % 12)) return;
      const x = PAD + (i + 1) * KW - BW / 2;
      const st = on.get(b);
      const cls = st ? ` on role-${st.tone.role}${st.lh ? ' lh' : ''}` : '';
      h += `<g class="pn-key black${cls}" data-midi="${b}">`;
      h += `<rect x="${x}" y="4" width="${BW}" height="${BH}" rx="2.5" fill="url(#${st ? 'pnB-' + st.tone.role : 'pnBlack'})"/>`;
      if (!st) h += `<rect x="${x + 3}" y="6" width="${BW - 6}" height="${BH - 14}" rx="2" fill="#fff" opacity=".06"/>`;
      if (st) {
        const txt = label(st.tone);
        h += `<circle class="pn-dot" cx="${x + BW / 2}" cy="${BH - 14}" r="8.2"/>`;
        h += `<text class="pn-t" x="${x + BW / 2}" y="${BH - 14}" dy=".36em" font-size="${fsz(txt, 9.5).toFixed(1)}">${txt}</text>`;
      }
      h += `</g>`;
    });

    // 左右手标注
    const xOf = (midi) => {
      let i = whites.indexOf(midi);
      if (i >= 0) return PAD + i * KW + KW / 2;
      i = whites.indexOf(midi - 1);
      return PAD + (i + 1) * KW;
    };
    const bx = xOf(lay.bass.midi);
    const x1 = xOf(lay.notes[0].midi);
    const x2 = xOf(lay.notes[lay.notes.length - 1].midi);
    h += `<text class="pn-hand" x="${bx}" y="${H - 8}">${tr('piano.lhBass')}</text>`;
    h += `<path class="pn-brace" d="M${x1 - 10} ${KH + 6} v5 H${x2 + 10} v-5"/>`;
    h += `<text class="pn-hand" x="${(x1 + x2) / 2}" y="${H - 4}">${tr('piano.rhChord')}</text>`;
    h += `</svg>`;
    return h;
  }

  CA.Piano = { layout, render, inversionCount, inversionForBass, inversionBass, invName };
})(typeof window !== 'undefined' ? window : globalThis);
