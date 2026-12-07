/* 页面状态与交互 */
(function () {
  'use strict';
  const { Theory: T, Guitar: GT, Piano: PN, Sound: SD, I18N } = window.CA;
  const t = I18N.t;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const store = {
    get(k, d) { try { const v = localStorage.getItem('chordatlas.' + k); return v === null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('chordatlas.' + k, v); } catch (e) { /* 隐私模式下忽略 */ } },
  };

  const state = {
    root: 'C',
    type: 'maj',
    bass: null,
    vi: 0,
    inv: 0,
    mode: 'lookup', // 'lookup' 查和弦 | 'identify' 点音识别
    pick: [-1, -1, -1, -1, -1, -1], // 识别模式下每根弦点中的品（-1 = 不弹）
    label: store.get('label', 'degree'),
    showAll: store.get('showAll', '1') === '1',
  };
  let chord = null;
  let voicings = [];

  /* ---------- 路由 ---------- */

  // 地址栏里的和弦标识只用字母、数字和连字符（如 #Cs-m7b5、#D-maj-over-Fs），
  // 这样在任何托管环境里都能原样传递；手动输入 #Cmaj7 这类写法也照样识别。
  const slugNote = (n) => n.replace(/#/g, 's');
  const unslugNote = (x) => x[0] + x.slice(1).replace(/s/g, '#');
  const TYPE_BY_SLUG = {};
  T.TYPES.forEach((x) => { TYPE_BY_SLUG[x.id.replace(/#/g, 's')] = x.id; });
  function chordSlug(c) {
    return slugNote(c.root) + '-' + c.type.id.replace(/#/g, 's') + (c.bass ? '-over-' + slugNote(c.bass) : '');
  }
  function readHash() {
    let h = location.hash.replace(/^#\/?/, '');
    try { h = decodeURIComponent(h); } catch (e) { /* 保留原样 */ }
    if (!h) return null;
    const m = /^([A-G](?:s|b)?)-([A-Za-z0-9]+)(?:-over-([A-G](?:s{1,2}|b{1,2})?))?$/.exec(h);
    if (m && TYPE_BY_SLUG[m[2]]) {
      return { root: unslugNote(m[1]), type: TYPE_BY_SLUG[m[2]], bass: m[3] ? unslugNote(m[3]) : null };
    }
    return T.parseChord(h);
  }
  function writeHash() {
    const h = '#' + chordSlug(chord);
    if (location.hash === h) return;
    try { location.hash = h; } catch (e) { /* 沙盒环境不允许时忽略 */ }
  }

  function setChord(root, type, bass, opt) {
    state.root = T.normalizeRoot(root);
    state.type = T.TYPE_BY_ID[type] ? type : 'maj';
    state.bass = bass || null;
    chord = T.buildChord(state.root, state.type, state.bass);
    state.bass = chord.bass;
    voicings = GT.voicings(chord);
    state.vi = Math.max(0, voicings.findIndex((v) => v.best));
    state.mode = 'lookup';
    if (opt && opt.custom) {
      // 从“点音识别”跳转过来：把用户点出来的按法也放进指法列表并选中
      const key = opt.custom.join(',');
      let i = voicings.findIndex((v) => v.key === key);
      if (i < 0) {
        const cv = GT.customVoicing(chord, opt.custom);
        if (cv.maxFret <= 5 || cv.maxFret - cv.base <= 4) {
          voicings = [cv].concat(voicings);
          i = 0;
        }
      }
      if (i >= 0) state.vi = i;
    }
    state.inv = chord.bass ? PN.inversionForBass(chord) : 0;
    renderAll();
    writeHash();
    if (opt && opt.play) strum('strum');
  }

  /* ---------- 渲染 ---------- */

  function renderRoots() {
    $('roots').innerHTML = T.ROOTS.map((r) =>
      `<button type="button" class="root${r === state.root ? ' on' : ''}${r.length > 1 ? ' acc' : ''}" data-root="${r}">${T.prettyNote(r)}</button>`
    ).join('');
    const el = $('roots');
    const on = el.querySelector('.root.on');
    if (on) {
      const er = el.getBoundingClientRect();
      const or = on.getBoundingClientRect();
      if (or.left < er.left || or.right > er.right) el.scrollLeft += or.left - er.left - el.clientWidth / 2;
    }
  }

  function renderTypes() {
    const rootP = T.prettyNote(state.root);
    let h = '';
    T.CATEGORIES.forEach((cat) => {
      const items = T.TYPES.filter((x) => x.cat === cat.id);
      h += `<div class="tgroup"><div class="tgroup-name">${T.catName(cat)}<span>${items.length}</span></div>`;
      items.forEach((x) => {
        h += `<button type="button" class="titem${x.id === state.type ? ' on' : ''}" data-type="${x.id}">` +
          `<b>${rootP}${esc(T.prettySuffix(x.suffix))}</b><span>${T.typeName(x)}</span></button>`;
      });
      h += `</div>`;
    });
    const el = $('types');
    el.innerHTML = h;
    const on = el.querySelector('.titem.on');
    if (on) {
      // 只滚动侧栏自身，避免带动整个页面
      const er = el.getBoundingClientRect();
      const or = on.getBoundingClientRect();
      if (or.top < er.top + 40 || or.bottom > er.bottom - 20) el.scrollTop += or.top - er.top - el.clientHeight / 2;
      if (or.left < er.left || or.right > er.right) el.scrollLeft += or.left - er.left - el.clientWidth / 2;
    }
  }

  function renderHero() {
    const ty = chord.type;
    const cat = T.CATEGORIES.find((c) => c.id === ty.cat);
    const rootP = T.prettyNote(chord.root);
    const alts = ty.alt.slice(0, 4).map((a) => rootP + a).join(' · ');
    const steps = T.structure(chord);
    const libIndex = T.ROOTS.indexOf(chord.root) * T.TYPES.length + ty.index + 1;

    let formula = '';
    chord.tones.forEach((x, i) => {
      if (i) formula += `<span class="f-sep">·</span>`;
      const simple = T.PC_PREFERRED[x.pc];
      const enh = x.name.length > 2 ? `<em>= ${T.prettyNote(simple)}</em>` : '';
      formula += `<button type="button" class="f-tone role-${x.role}${x.optional ? ' opt' : ''}" data-pc="${x.pc}" title="${x.optional ? t('hero.optional', { name: T.toneName(x) }) : T.toneName(x)}">` +
        `<span class="f-deg">${x.label}</span><span class="f-name">${T.prettyNote(x.name)}${enh}</span><span class="f-cn">${T.toneName(x, true)}</span></button>`;
    });

    // 低音 / 转位
    let bassRow = `<button type="button" class="chip${!chord.bass ? ' on' : ''}" data-bass="">${t('hero.rootPos')}</button>`;
    chord.tones.slice(1).forEach((x) => {
      const on = chord.bass && T.notePc(chord.bass) === x.pc;
      bassRow += `<button type="button" class="chip${on ? ' on' : ''}" data-bass="${x.name}">/${T.prettyNote(x.name)}</button>`;
    });
    if (chord.bass && !chord.tones.some((x) => x.pc === chord.bassPc)) {
      bassRow += `<button type="button" class="chip on" data-bass="${chord.bass}">/${T.prettyNote(chord.bass)}</button>`;
    }

    $('hero').innerHTML = `
      <button type="button" class="hero-nav prev" data-dir="-1" aria-label="${t('hero.prev')}" title="${t('hero.prev')} (←)">‹</button>
      <div class="hero-body">
        <div class="hero-left">
          <div class="kicker">${T.catName(cat)}<span>${t('hero.index', { i: libIndex, n: T.ROOTS.length * T.TYPES.length })}</span></div>
          <h1><span class="h-root">${rootP}</span><span class="h-suf">${esc(T.prettySuffix(ty.suffix))}</span>${chord.bass ? `<span class="h-bass">/${T.prettyNote(chord.bass)}</span>` : ''}</h1>
          <div class="hero-cn">${T.chordName(chord.root, ty)}${chord.bass ? `<span class="on-bass">${t('hero.onBass', { note: T.prettyNote(chord.bass) })}</span>` : ''}</div>
          ${alts ? `<div class="alias">${t('hero.alias')} <span>${esc(alts)}</span></div>` : ''}
          <p class="desc">${T.typeDesc(ty)}</p>
        </div>
        <div class="hero-right">
          <div class="formula">${formula}</div>
          <div class="struct"><b>${t('hero.struct')}</b>${steps.map((s) => `<span>${s}</span>`).join('<i>+</i>')}</div>
          <div class="bass-row"><b>${t('hero.bass')}</b>${bassRow}</div>
        </div>
      </div>
      <button type="button" class="hero-nav next" data-dir="1" aria-label="${t('hero.next')}" title="${t('hero.next')} (→)">›</button>`;
    document.title = `${chord.pretty} ${T.typeName(ty)} · ${I18N.BRAND}`;
  }

  function voicingMeta(v) {
    const pos = v.hasOpen || !v.base ? t('v.open') : t('v.fret', { n: v.base });
    const tags = [];
    if (v.custom) tags.push(t('v.custom'));
    if (v.shape) tags.push(v.shape === 'open' ? t('v.shape.open') : t('v.shape', { s: v.shape }));
    else if (v.hasOpen) tags.push(t('v.hasOpen'));
    if (v.barre) tags.push(t('v.barre'));
    if (v.omitted.length) tags.push(t('v.omit', { list: v.omitted.map((x) => T.prettySuffix(x)).join(' ') }));
    return { pos, tags };
  }

  function renderFretboard(fresh) {
    if (state.mode === 'identify') {
      const res = identifyNow();
      const top = res.matches[0] ? T.buildChord(res.matches[0].root, res.matches[0].type, res.matches[0].bass) : null;
      const v = res.notes.length ? { frets: state.pick } : null;
      $('fretboard').innerHTML = GT.renderFretboard(top, v, { label: state.label, showAll: false, pick: state.pick, fresh: fresh || '' });
      return;
    }
    const v = voicings[state.vi] || null;
    $('fretboard').innerHTML = GT.renderFretboard(chord, v, { label: state.label, showAll: state.showAll });
  }

  /* ---------- 点音识别 ---------- */

  function pickedNotes() {
    const notes = [];
    state.pick.forEach((f, s) => { if (f >= 0) notes.push({ s, f, midi: GT.TUNING[s] + f, pc: (GT.TUNING[s] + f) % 12 }); });
    return notes.sort((a, b) => a.midi - b.midi);
  }
  function identifyNow() {
    const notes = pickedNotes();
    return { notes, matches: T.identify(notes.map((x) => x.pc)) };
  }
  function matchNote(r) {
    const bits = [];
    bits.push(r.bass ? t('id.inBass', { note: T.prettyNote(T.buildChord(r.root, r.type, r.bass).bass) }) : t('id.rootBass'));
    if (r.missing.length) bits.push(t('id.omits', { list: r.missing.map((x) => T.prettySuffix(x)).join(t('list.sep')) }));
    return bits.join(' · ');
  }
  let idMatches = [];
  function renderIdentify() {
    const box = $('identifyBox');
    const { notes, matches } = identifyNow();
    idMatches = matches;
    if (!notes.length) {
      box.innerHTML = `<div class="id-empty"><b>${t('id.empty')}</b>` +
        `<span>${t('id.emptySub')}</span></div>`;
      return;
    }
    const top = matches[0] ? T.buildChord(matches[0].root, matches[0].type, matches[0].bass) : null;
    const nameOf = (pc) => {
      const tone = top && top.tones.find((x) => x.pc === pc);
      // 重升 / 重降（如 F♯♯）在这里换成更直观的等音写法
      if (tone) return { name: T.prettyNote(tone.name.length > 2 ? T.PC_PREFERRED[pc] : tone.name), role: tone.role, deg: tone.label };
      return { name: T.prettyNote(top && pc === top.bassPc ? top.bass : T.PC_PREFERRED[pc]), role: 'bass', deg: '' };
    };
    let h = `<div class="id-head"><b>${t('id.yours')}</b><span class="id-notes">` +
      notes.map((x) => { const n = nameOf(x.pc); return `<span class="role-${n.role}">${n.name}${n.deg ? `<sub>${n.deg}</sub>` : ''}</span>`; }).join('') +
      `</span><code>${GT.fretString({ frets: state.pick })}</code></div>`;

    if (!matches.length) {
      const distinct = new Set(notes.map((x) => x.pc)).size;
      let msg;
      if (distinct === 1) msg = t('id.one', { note: nameOf(notes[0].pc).name });
      else if (distinct === 2) {
        const hi = notes.find((x) => x.pc !== notes[0].pc);
        msg = t('id.two', { iv: T.intervalName(hi.pc - notes[0].pc) });
      } else msg = t('id.none');
      h += `<p class="id-msg">${msg}</p>`;
      box.innerHTML = h;
      return;
    }
    const m = matches[0];
    h += `<div class="id-main"><button type="button" class="id-top" data-i="0">` +
      `<span class="id-kicker">${m.exact && matches.length === 1 ? t('id.is') : t('id.likely')}</span>` +
      `<span class="id-name">${esc(top.pretty)}</span>` +
      `<span class="id-cn">${T.chordName(top.root, top.type)}</span>` +
      `<span class="id-why">${matchNote(m)}</span>` +
      `<span class="id-go">${t('id.open')}</span></button>`;
    if (matches.length > 1) {
      h += `<div class="id-alts"><b>${t('id.alts')}</b>` + matches.slice(1).map((r, i) => {
        const c = T.buildChord(r.root, r.type, r.bass);
        return `<button type="button" class="id-alt" data-i="${i + 1}"><strong>${esc(c.pretty)}</strong><span>${T.typeName(c.type)} · ${matchNote(r)}</span></button>`;
      }).join('') + `</div>`;
    }
    h += `</div>`;
    box.innerHTML = h;
  }
  function renderGuitar(fresh) {
    const on = state.mode === 'identify';
    $('guitarPanel').classList.toggle('identify', on);
    $('identifyBtn').innerHTML = on ? t('id.done') : `<span aria-hidden="true">🎯</span> ${t('id.btn')}`;
    $('identifyBtn').classList.toggle('on', on);
    renderFretboard(fresh);
    if (on) renderIdentify(); else renderVoicings();
  }
  function enterIdentify(scroll) {
    state.mode = 'identify';
    renderGuitar();
    if (scroll) $('guitarPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function exitIdentify() {
    state.mode = 'lookup';
    renderGuitar();
  }
  function togglePick(s, f) {
    state.pick[s] = state.pick[s] === f ? -1 : f;
    renderGuitar(s + ':' + f);
    if (state.pick[s] === f) {
      SD.guitar([GT.TUNING[s] + f], 0);
      hitGuitar(s, f);
    }
  }
  function openMatch(i) {
    const r = idMatches[i];
    if (!r) return;
    setChord(r.root, r.type, r.bass, { custom: state.pick.slice(), play: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderVoicings() {
    const el = $('voicings');
    $('voicingCount').textContent = voicings.length ? t('voicings.count', { n: voicings.length }) : '';
    if (!voicings.length) {
      el.innerHTML = `<p class="empty">${t('voicings.empty')}</p>`;
      return;
    }
    el.innerHTML = voicings.map((v, i) => {
      const m = voicingMeta(v);
      return `<button type="button" class="vcard${i === state.vi ? ' on' : ''}" data-vi="${i}" aria-pressed="${i === state.vi}">` +
        (v.best ? `<span class="badge">${t('v.best')}</span>` : '') +
        GT.renderChordBox(chord, v, state.label) +
        `<span class="v-pos">${m.pos}</span>` +
        `<span class="v-frets${v.maxFret >= 10 ? ' wide' : ''}">${GT.fretString(v)}</span>` +
        `<span class="v-tags">${m.tags.map((x) => `<i>${x}</i>`).join('')}</span>` +
        `</button>`;
    }).join('');
  }

  function pianoLayout() {
    return PN.layout(chord, state.inv);
  }
  function renderPiano() {
    const n = PN.inversionCount(chord);
    if (state.inv >= n) state.inv = 0;
    let seg = '';
    for (let i = 0; i < n; i++) {
      seg += `<button type="button" class="${i === state.inv ? 'on' : ''}" data-inv="${i}">${PN.invName(i)}</button>`;
    }
    $('invSeg').innerHTML = seg;
    const lay = pianoLayout();
    $('piano').innerHTML = PN.render(chord, lay, state.label);
    const names = lay.notes.map((x) => `<span class="role-${x.tone.role}">${T.prettyNote(x.tone.name)}</span>`).join('<i>–</i>');
    const bassName = T.prettyNote(lay.bass.tone.name || chord.root);
    $('pianoNotes').innerHTML = `<b>${t('piano.lh')}</b><span class="role-${lay.bass.tone.role}">${bassName}</span><b>${t('piano.rh')}</b>${names}` +
      (state.inv ? `<em>${t('piano.close')}</em>` : (chord.tones.some((x) => x.semis > 12) ? `<em>${t('piano.ext')}</em>` : ''));
  }

  function renderDiatonic() {
    const d = T.diatonic(chord.root);
    const rootP = T.prettyNote(chord.root);
    const row = (list, key) => list.map((x) => {
      const c = T.buildChord(x.root, x[key]);
      const on = c.root === chord.root && c.type.id === chord.type.id && !chord.bass;
      return `<button type="button" class="dchip${on ? ' on' : ''}" data-root="${c.root}" data-type="${c.type.id}"><small>${x.numeral}</small>${esc(c.pretty)}</button>`;
    }).join('');
    $('diatonicPanel').innerHTML = `
      <div class="panel-head"><h2><span class="ico" aria-hidden="true">🎼</span>${t('dia.title', { root: rootP })}</h2><span class="hint">${t('dia.hint')}</span></div>
      <div class="dia">
        <div class="dia-row"><b>${t('dia.majTriad', { root: rootP })}</b><div>${row(d.major, 'triad')}</div></div>
        <div class="dia-row"><b>${t('dia.majSeventh', { root: rootP })}</b><div>${row(d.major, 'seventh')}</div></div>
        <div class="dia-row"><b>${t('dia.minTriad', { root: rootP })}</b><div>${row(d.minor, 'triad')}</div></div>
        <div class="dia-row"><b>${t('dia.minSeventh', { root: rootP })}</b><div>${row(d.minor, 'seventh')}</div></div>
      </div>`;
  }

  function renderToggles() {
    $('labelSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.label === state.label));
    $('showAll').checked = state.showAll;
  }

  // 页面上不随和弦变化的文字（静态标记 + 收录数量 + 语言按钮）
  function renderStatic() {
    I18N.apply(document);
    $('count').innerHTML = t('count', { n: T.ROOTS.length * T.TYPES.length });
    $('langBtn').textContent = t('lang.switch');
    $('langBtn').title = t('lang.title');
    $('langBtn').setAttribute('aria-label', t('lang.title'));
  }

  function renderAll() {
    renderRoots();
    renderTypes();
    renderHero();
    renderToggles();
    renderGuitar();
    renderPiano();
    renderDiatonic();
  }

  /* ---------- 试听与动画 ---------- */

  let timers = [];
  function clearTimers() {
    timers.forEach(clearTimeout);
    timers = [];
  }
  function hitGuitar(s, f) {
    const fb = $('fretboard');
    const dot = fb.querySelector(`.fb-dot[data-s="${s}"][data-f="${f}"]`);
    const str = fb.querySelector(`.fb-string[data-s="${s}"]`);
    [dot, str].forEach((el) => {
      if (!el) return;
      el.classList.remove('hit');
      void el.getBoundingClientRect();
      el.classList.add('hit');
    });
  }
  function strum(mode) {
    const v = state.mode === 'identify' ? { frets: state.pick } : voicings[state.vi];
    if (!v) return;
    const notes = [];
    for (let s = 0; s < 6; s++) if (v.frets[s] >= 0) notes.push({ s, f: v.frets[s], midi: GT.TUNING[s] + v.frets[s] });
    const gap = mode === 'arp' ? 0.22 : 0.04;
    SD.guitar(notes.map((x) => x.midi), gap);
    clearTimers();
    notes.forEach((x, i) => timers.push(setTimeout(() => hitGuitar(x.s, x.f), 30 + i * gap * 1000)));
  }
  function hitKey(midi) {
    const el = $('piano').querySelector(`.pn-key[data-midi="${midi}"]`);
    if (!el) return;
    el.classList.remove('hit');
    void el.getBoundingClientRect();
    el.classList.add('hit');
  }
  function playPiano(mode) {
    const lay = pianoLayout();
    const midis = [lay.bass.midi].concat(lay.notes.map((x) => x.midi));
    const gap = mode === 'arp' ? 0.2 : 0.012;
    SD.piano(midis, gap);
    clearTimers();
    midis.forEach((m, i) => timers.push(setTimeout(() => hitKey(m), 30 + i * gap * 1000)));
  }

  function selectVoicing(i, play) {
    if (!voicings.length) return;
    state.vi = (i + voicings.length) % voicings.length;
    renderFretboard();
    renderVoicings();
    const on = $('voicings').querySelector('.vcard.on');
    if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (play) strum('strum');
  }

  /* ---------- 搜索 ---------- */

  const q = $('q');
  const sug = $('suggest');
  let results = [];
  let cursor = 0;

  function renderSuggest() {
    const text = q.value.trim();
    if (!text) { sug.hidden = true; return; }
    results = T.search(text, state.root);
    cursor = 0;
    if (!results.length) {
      sug.innerHTML = `<li class="none">${t('search.none')}</li>`;
      sug.hidden = false;
      return;
    }
    sug.innerHTML = results.map((r, i) => {
      const c = T.buildChord(r.root, r.type, r.bass);
      return `<li role="option" class="${i === 0 ? 'on' : ''}" data-i="${i}"><b>${esc(c.pretty)}</b><span>${T.chordName(c.root, c.type)}</span>` +
        `<em>${c.tones.map((x) => T.prettyNote(x.name)).join(' ')}</em></li>`;
    }).join('');
    sug.hidden = false;
  }
  function moveCursor(d) {
    if (!results.length) return;
    cursor = (cursor + d + results.length) % results.length;
    sug.querySelectorAll('li').forEach((li, i) => {
      li.classList.toggle('on', i === cursor);
      if (i === cursor) li.scrollIntoView({ block: 'nearest' });
    });
  }
  function commit(i) {
    const r = results[i];
    if (!r) return;
    q.value = '';
    sug.hidden = true;
    q.blur();
    setChord(r.root, r.type, r.bass, { play: true });
  }

  q.addEventListener('input', renderSuggest);
  q.addEventListener('focus', renderSuggest);
  q.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); moveCursor(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveCursor(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); if (!sug.hidden) commit(cursor); }
    else if (e.key === 'Escape') { q.value = ''; sug.hidden = true; q.blur(); }
  });
  sug.addEventListener('mousedown', (e) => {
    const li = e.target.closest('li[data-i]');
    if (!li) return;
    e.preventDefault();
    commit(+li.dataset.i);
  });
  document.addEventListener('mousedown', (e) => {
    if (!e.target.closest('.search')) sug.hidden = true;
  });

  /* ---------- 事件 ---------- */

  $('roots').addEventListener('click', (e) => {
    const b = e.target.closest('[data-root]');
    if (b) setChord(b.dataset.root, state.type, null, { play: true });
  });
  $('types').addEventListener('click', (e) => {
    const b = e.target.closest('[data-type]');
    if (b) setChord(state.root, b.dataset.type, null, { play: true });
  });
  $('hero').addEventListener('click', (e) => {
    const nav = e.target.closest('[data-dir]');
    if (nav) return step(+nav.dataset.dir);
    const bass = e.target.closest('[data-bass]');
    if (bass) return setChord(state.root, state.type, bass.dataset.bass || null, { play: true });
    const tone = e.target.closest('[data-pc]');
    if (tone) {
      const pc = +tone.dataset.pc;
      let m = 48 + pc;
      if (m < 52) m += 12;
      SD.guitar([m], 0);
    }
  });
  $('diatonicPanel').addEventListener('click', (e) => {
    const b = e.target.closest('[data-type]');
    if (!b) return;
    setChord(b.dataset.root, b.dataset.type, null, { play: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  $('voicings').addEventListener('click', (e) => {
    const b = e.target.closest('[data-vi]');
    if (b) selectVoicing(+b.dataset.vi, true);
  });
  $('fretboard').addEventListener('click', (e) => {
    if (state.mode === 'identify') {
      const c = e.target.closest('.fb-dot, .fb-cell');
      if (c) togglePick(+c.dataset.s, +c.dataset.f);
      return;
    }
    const d = e.target.closest('.fb-dot');
    if (!d) return;
    const s = +d.dataset.s;
    const f = +d.dataset.f;
    SD.guitar([GT.TUNING[s] + f], 0);
    hitGuitar(s, f);
  });
  $('piano').addEventListener('click', (e) => {
    const k = e.target.closest('.pn-key');
    if (!k) return;
    SD.piano([+k.dataset.midi], 0);
    hitKey(+k.dataset.midi);
  });
  $('labelSeg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-label]');
    if (!b) return;
    state.label = b.dataset.label;
    store.set('label', state.label);
    renderToggles();
    renderGuitar();
    renderPiano();
  });
  $('identifyBtn').addEventListener('click', () => (state.mode === 'identify' ? exitIdentify() : enterIdentify(false)));
  $('identifyTop').addEventListener('click', () => enterIdentify(true));
  $('pickClear').addEventListener('click', () => { state.pick = [-1, -1, -1, -1, -1, -1]; renderGuitar(); });
  $('pickLoad').addEventListener('click', () => {
    const v = voicings[state.vi];
    if (!v) return;
    state.pick = v.frets.slice();
    renderGuitar();
    strum('strum');
  });
  $('identifyBox').addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]');
    if (b) openMatch(+b.dataset.i);
  });
  $('showAll').addEventListener('change', (e) => {
    state.showAll = e.target.checked;
    store.set('showAll', state.showAll ? '1' : '0');
    renderFretboard();
  });
  $('invSeg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-inv]');
    if (!b) return;
    state.inv = +b.dataset.inv;
    renderPiano();
    playPiano('block');
  });
  $('langBtn').addEventListener('click', () => {
    I18N.setLang(I18N.lang === 'zh' ? 'en' : 'zh');
    renderStatic();
    renderAll();
    if (!sug.hidden) renderSuggest();
  });
  $('strum').addEventListener('click', () => strum('strum'));
  $('arp').addEventListener('click', () => strum('arp'));
  $('pianoPlay').addEventListener('click', () => playPiano('block'));
  $('pianoArp').addEventListener('click', () => playPiano('arp'));

  function step(dir) {
    const nb = T.neighbor(state.root, state.type, dir);
    setChord(nb.root, nb.type, null, { play: true });
  }

  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (e.key === '/') { e.preventDefault(); q.focus(); q.select(); }
    else if (state.mode === 'identify') {
      // 识别模式下方向键不翻页，免得误触把点好的音丢掉
      if (e.key === 'Escape') exitIdentify();
      else if (e.key === ' ' && tag !== 'button') { e.preventDefault(); strum('strum'); }
    }
    else if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); selectVoicing(state.vi + 1, true); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); selectVoicing(state.vi - 1, true); }
    else if (e.key === ' ' && tag !== 'button') { e.preventDefault(); strum('strum'); }
  });

  window.addEventListener('hashchange', () => {
    const p = readHash();
    if (!p) return;
    const c = T.buildChord(p.root, p.type, p.bass);
    if (c.id !== chord.id) setChord(p.root, p.type, p.bass);
  });

  /* ---------- 启动 ---------- */

  renderStatic();
  const init = readHash() || { root: 'C', type: 'maj', bass: null };
  setChord(init.root, init.type, init.bass);
})();
