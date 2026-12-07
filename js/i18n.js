/* 界面语言：中文 / English。乐理术语（和弦名、音程名）的两种语言放在 theory.js 里。 */
(function (G) {
  'use strict';
  const CA = (G.CA = G.CA || {});
  const BRAND = 'RichardChords';
  const LANGS = ['zh', 'en'];
  const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
  const ZH_ORD = ['一', '二', '三', '四', '五', '六'];

  const STR = {
    zh: {
      'html.lang': 'zh-CN',
      'page.title': `${BRAND} · 吉他与钢琴和弦查询`,
      'page.desc': '按乐理收录的吉他与钢琴和弦字典：918 个和弦，指板图、指法、键位、组成音与试听。',
      'brand.home': `${BRAND} 首页`,
      'brand.sub': '吉他 · 钢琴',
      'lang.switch': 'EN',
      'lang.title': 'Switch to English',
      'search.ph': '搜索和弦：Cmaj7、F#m7b5、Bb9、D/F#、大七…',
      'search.aria': '搜索和弦',
      'search.none': '没有找到这个和弦。试试 <b>Cmaj7</b>、<b>F#m7b5</b>、<b>Bb9</b>、<b>D/F#</b> 或 <b>小七</b>',
      'count': '共收录 <b>{n}</b> 个和弦',
      'top.identify': ' 点指板识别和弦',
      'top.identify.title': '在指板上点出你按的音，告诉你这是什么和弦',
      'roots.aria': '根音',
      'types.aria': '和弦类型',

      'hero.optional': '{name}（吉他上可省略）',
      'hero.rootPos': '原位',
      'hero.prev': '上一个和弦',
      'hero.next': '下一个和弦',
      'hero.index': '第 {i} / {n} 个',
      'hero.onBass': '{note} 低音',
      'hero.alias': '也写作',
      'hero.struct': '音程结构',
      'hero.bass': '低音 / 转位',

      'guitar': '吉他',
      'guitar.idSub': '· 点音识别和弦',
      'label.aria': '音点标注',
      'label.degree': '级数',
      'label.name': '音名',
      'showAll': '全指板和弦音',
      'strum': '扫弦',
      'arp': '分解',
      'pick.load': '载入刚才的指法',
      'pick.clear': '清空',
      'id.btn': '点音识别和弦',
      'id.done': '完成',
      'legend.root': '根音',
      'legend.chord': '和弦音',
      'legend.color': '色彩音（六度与延伸音）',
      'legend.hint': '白圈 = 当前指法 · 点击音点可单独试听',
      'voicings': '常用指法',
      'voicings.hint': '按把位由低到高排列 · ↑ ↓ 切换',
      'voicings.count': '共 {n} 种',
      'voicings.empty': '这个和弦在标准调弦下没有找到顺手的指法，可参考上方指板上的全部和弦音自行组合。',
      'v.best': '推荐',
      'v.open': '开放把位',
      'v.fret': '{n} 品',
      'v.custom': '你的按法',
      'v.shape.open': '开放和弦',
      'v.shape': '{s} 型',
      'v.hasOpen': '含空弦',
      'v.barre': '横按',
      'v.omit': '省 {list}',
      'fb.aria': '{chord} 吉他指板图',
      'fb.pickAria': '点选指板上的音来识别和弦',
      'bass.dot': '低',
      'cb.base': '{n}品',

      'id.empty': '在上面的指板上点出你按的音',
      'id.emptySub': '每根弦点一个位置；弦枕左侧是空弦；再点一次取消。没点的弦视为不弹。',
      'id.yours': '你按的音',
      'id.one': '只有一个音（{note}），再点一两个音就能判断和弦了。',
      'id.two': '两个音之间是<b>{iv}</b>，还不足以确定和弦，再加一个音试试。',
      'id.none': '这组音不对应收录的常见和弦。可以检查有没有点错品，或者去掉一个音再看。',
      'id.is': '这是',
      'id.likely': '最可能是',
      'id.open': '查看完整和弦 →',
      'id.alts': '也可以理解为',
      'id.inBass': '{note} 在低音',
      'id.rootBass': '根音在低音',
      'id.omits': '省略 {list} 音',
      'list.sep': '、',

      'piano': '钢琴',
      'inv.aria': '转位',
      'inv': (p) => (p.i ? `第${ZH_ORD[p.i - 1]}转位` : '原位'),
      'piano.play': '齐奏',
      'piano.aria': '{chord} 钢琴键位图',
      'piano.lh': '左手',
      'piano.rh': '右手',
      'piano.lhBass': '左手 · 低音',
      'piano.rhChord': '右手 · 和弦',
      'piano.close': '转位采用密集排列（收拢在一个八度内）',
      'piano.ext': '九、十一、十三音叠在高八度',

      'dia.title': '{root} 调的顺阶和弦',
      'dia.hint': '点一下直接跳转',
      'dia.majTriad': '{root} 大调 · 三和弦',
      'dia.majSeventh': '{root} 大调 · 七和弦',
      'dia.minTriad': '{root} 小调 · 三和弦',
      'dia.minSeventh': '{root} 小调 · 七和弦',

      'foot.identify': '不知道和弦名？点吉他面板里的“点音识别和弦”，在指板上点出你按的音即可反查。',
      'foot.keys': '快捷键：<kbd>/</kbd> 搜索 · <kbd>←</kbd><kbd>→</kbd> 上 / 下一个和弦 · <kbd>↑</kbd><kbd>↓</kbd> 切换指法 · <kbd>空格</kbd> 试听',
      'foot.about': '全部和弦按乐理公式实时推导：音名拼写、吉他指法、钢琴转位与声音均由程序生成，无需联网。',
    },

    en: {
      'html.lang': 'en',
      'page.title': `${BRAND} · Guitar & Piano Chord Finder`,
      'page.desc': 'A guitar and piano chord dictionary built from music theory: 918 chords with fretboard maps, fingerings, keyboard layouts, chord tones and playback.',
      'brand.home': `${BRAND} home`,
      'brand.sub': 'Guitar · Piano',
      'lang.switch': '中文',
      'lang.title': '切换到中文',
      'search.ph': 'Search chords: Cmaj7, F#m7b5, Bb9, D/F#, minor seventh…',
      'search.aria': 'Search chords',
      'search.none': 'No chord found. Try <b>Cmaj7</b>, <b>F#m7b5</b>, <b>Bb9</b>, <b>D/F#</b> or <b>minor seventh</b>',
      'count': '<b>{n}</b> chords',
      'top.identify': ' Identify a chord',
      'top.identify.title': 'Tap the notes you are playing on the fretboard to find out which chord it is',
      'roots.aria': 'Root note',
      'types.aria': 'Chord type',

      'hero.optional': '{name} (can be left out on guitar)',
      'hero.rootPos': 'Root position',
      'hero.prev': 'Previous chord',
      'hero.next': 'Next chord',
      'hero.index': 'No. {i} of {n}',
      'hero.onBass': '{note} in the bass',
      'hero.alias': 'Also written',
      'hero.struct': 'Interval stack',
      'hero.bass': 'Bass / inversion',

      'guitar': 'Guitar',
      'guitar.idSub': '· identify a chord from its notes',
      'label.aria': 'Dot labels',
      'label.degree': 'Degrees',
      'label.name': 'Notes',
      'showAll': 'All chord tones',
      'strum': 'Strum',
      'arp': 'Arpeggio',
      'pick.load': 'Load current shape',
      'pick.clear': 'Clear',
      'id.btn': 'Identify by notes',
      'id.done': 'Done',
      'legend.root': 'Root',
      'legend.chord': 'Chord tones',
      'legend.color': 'Color tones (6ths and extensions)',
      'legend.hint': 'White ring = current shape · tap a dot to hear it',
      'voicings': 'Common shapes',
      'voicings.hint': 'Low to high position · ↑ ↓ to switch',
      'voicings.count': '({n})',
      'voicings.empty': 'No comfortable shape was found for this chord in standard tuning. Use the chord tones shown on the fretboard above to build your own.',
      'v.best': 'Best',
      'v.open': 'Open position',
      'v.fret': 'Fret {n}',
      'v.custom': 'Your shape',
      'v.shape.open': 'Open chord',
      'v.shape': '{s} shape',
      'v.hasOpen': 'Open strings',
      'v.barre': 'Barre',
      'v.omit': 'no {list}',
      'fb.aria': '{chord} guitar fretboard diagram',
      'fb.pickAria': 'Tap notes on the fretboard to identify a chord',
      'bass.dot': 'Bs',
      'cb.base': '{n}fr',

      'id.empty': 'Tap the notes you are playing on the fretboard above',
      'id.emptySub': 'One spot per string; left of the nut is the open string; tap again to remove. Untapped strings are not played.',
      'id.yours': 'Your notes',
      'id.one': 'Only one note ({note}) — add one or two more to identify a chord.',
      'id.two': 'These two notes are a <b>{iv}</b> apart — not enough to pin down a chord yet. Try adding another note.',
      'id.none': 'These notes do not match any chord in the library. Check for a misplaced fret, or remove a note and try again.',
      'id.is': 'This is',
      'id.likely': 'Most likely',
      'id.open': 'Open full chord →',
      'id.alts': 'Could also be',
      'id.inBass': '{note} in the bass',
      'id.rootBass': 'root in the bass',
      'id.omits': 'omits {list}',
      'list.sep': ', ',

      'piano': 'Piano',
      'inv.aria': 'Inversion',
      'inv': (p) => (p.i ? `${ORD[p.i - 1]} inv.` : 'Root pos.'),
      'piano.play': 'Play',
      'piano.aria': '{chord} piano keyboard diagram',
      'piano.lh': 'Left',
      'piano.rh': 'Right',
      'piano.lhBass': 'Left hand · bass',
      'piano.rhChord': 'Right hand · chord',
      'piano.close': 'Inversions use close position (within one octave)',
      'piano.ext': '9ths, 11ths and 13ths are stacked an octave up',

      'dia.title': 'Diatonic chords in {root}',
      'dia.hint': 'Tap to jump',
      'dia.majTriad': '{root} major · triads',
      'dia.majSeventh': '{root} major · sevenths',
      'dia.minTriad': '{root} minor · triads',
      'dia.minSeventh': '{root} minor · sevenths',

      'foot.identify': 'Don’t know what a chord is called? Click “Identify by notes” in the guitar panel and tap the notes you are playing on the fretboard.',
      'foot.keys': 'Shortcuts: <kbd>/</kbd> search · <kbd>←</kbd><kbd>→</kbd> previous / next chord · <kbd>↑</kbd><kbd>↓</kbd> switch shape · <kbd>Space</kbd> play',
      'foot.about': 'Every chord is derived on the fly from music-theory formulas: note spelling, guitar shapes, piano inversions and sound are all generated in your browser — no network needed.',
    },
  };

  const KEY = 'chordatlas.lang';
  function detect() {
    try {
      const m = /[?&]lang=(zh|en)\b/.exec(G.location ? G.location.search : '');
      if (m) return m[1];
    } catch (e) { /* 忽略 */ }
    try {
      const v = G.localStorage && G.localStorage.getItem(KEY);
      if (LANGS.includes(v)) return v;
    } catch (e) { /* 隐私模式下忽略 */ }
    const nav = (G.navigator && (G.navigator.language || '')) || '';
    if (!nav) return 'zh';
    return /^zh\b/i.test(nav) ? 'zh' : 'en';
  }

  let lang = detect();

  function t(key, p) {
    let s = STR[lang][key];
    if (s === undefined) s = STR.zh[key];
    if (s === undefined) return key;
    if (typeof s === 'function') return s(p || {});
    return p ? s.replace(/\{(\w+)\}/g, (m, k) => (p[k] === undefined ? m : p[k])) : s;
  }

  function setLang(l) {
    if (!LANGS.includes(l)) return;
    lang = l;
    try { G.localStorage.setItem(KEY, l); } catch (e) { /* 忽略 */ }
    // 地址里带着 ?lang= 时一起改掉，免得刷新后又跳回去
    try {
      const loc = G.location;
      if (/[?&]lang=/.test(loc.search)) {
        G.history.replaceState(null, '', loc.pathname + loc.search.replace(/([?&]lang=)\w+/, '$1' + l) + loc.hash);
      }
    } catch (e) { /* 沙盒环境不允许时忽略 */ }
  }

  // 把页面里带 data-i18n* 标记的静态文字换成当前语言
  function apply(doc) {
    doc = doc || G.document;
    if (!doc) return;
    doc.documentElement.lang = t('html.lang');
    doc.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.getAttribute('data-i18n')); });
    doc.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = t(el.getAttribute('data-i18n-html')); });
    doc.querySelectorAll('[data-i18n-attr]').forEach((el) => {
      el.getAttribute('data-i18n-attr').split(';').forEach((pair) => {
        const i = pair.indexOf(':');
        if (i > 0) el.setAttribute(pair.slice(0, i).trim(), t(pair.slice(i + 1).trim()));
      });
    });
  }

  CA.I18N = {
    BRAND, LANGS, t, setLang, apply,
    get lang() { return lang; },
  };
})(typeof window !== 'undefined' ? window : globalThis);
