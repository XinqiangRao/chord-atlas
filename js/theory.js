/* 乐理引擎：音名拼写、和弦库、和弦名解析与搜索 */
(function (G) {
  'use strict';
  const CA = (G.CA = G.CA || {});

  const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  const LETTER_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  // 收录的 17 个根音（含常用的等音写法）
  const ROOTS = ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B'];
  const PC_PREFERRED = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const BASE_SEMIS = { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11, 9: 14, 11: 17, 13: 21 };

  const INTERVAL_CN = {
    '1': '根音', '2': '大二度', 'b3': '小三度', '3': '大三度', '4': '纯四度',
    'b5': '减五度', '5': '纯五度', '#5': '增五度', '6': '大六度',
    'bb7': '减七度', 'b7': '小七度', '7': '大七度',
    'b9': '小九度', '9': '大九度', '#9': '增九度',
    '11': '纯十一度', '#11': '增十一度', 'b13': '小十三度', '13': '大十三度',
  };
  const STEP_CN = {
    1: '小二度', 2: '大二度', 3: '小三度', 4: '大三度', 5: '纯四度', 6: '三全音',
    7: '纯五度', 8: '小六度', 9: '大六度', 10: '小七度', 11: '大七度',
  };

  const INTERVAL_EN = {
    '1': 'Root', '2': 'Major 2nd', 'b3': 'Minor 3rd', '3': 'Major 3rd', '4': 'Perfect 4th',
    'b5': 'Diminished 5th', '5': 'Perfect 5th', '#5': 'Augmented 5th', '6': 'Major 6th',
    'bb7': 'Diminished 7th', 'b7': 'Minor 7th', '7': 'Major 7th',
    'b9': 'Minor 9th', '9': 'Major 9th', '#9': 'Augmented 9th',
    '11': 'Perfect 11th', '#11': 'Augmented 11th', 'b13': 'Minor 13th', '13': 'Major 13th',
  };
  const STEP_EN = {
    1: 'minor 2nd', 2: 'major 2nd', 3: 'minor 3rd', 4: 'major 3rd', 5: 'perfect 4th', 6: 'tritone',
    7: 'perfect 5th', 8: 'minor 6th', 9: 'major 6th', 10: 'minor 7th', 11: 'major 7th',
  };
  // 当前界面语言；没有加载 i18n.js（比如在 Node 里跑测试）时按中文处理
  const isEn = () => !!(CA.I18N && CA.I18N.lang === 'en');

  function notePc(name) {
    let pc = LETTER_PC[name[0]];
    for (const c of name.slice(1)) pc += c === '#' ? 1 : -1;
    return ((pc % 12) + 12) % 12;
  }
  function prettyNote(name) {
    return name[0] + name.slice(1).replace(/#/g, '♯').replace(/b/g, '♭');
  }
  function prettySuffix(s) {
    return s.replace(/#/g, '♯').replace(/b/g, '♭');
  }
  function normalizeRoot(name) {
    return ROOTS.includes(name) ? name : PC_PREFERRED[notePc(name)];
  }

  function parseInterval(token) {
    const m = /^(bb|b|#)?(\d+)$/.exec(token);
    const num = +m[2];
    const alter = m[1] === 'bb' ? -2 : m[1] === 'b' ? -1 : m[1] === '#' ? 1 : 0;
    let role = 'color';
    if (num === 1) role = 'root';
    else if (num === 2 || num === 3 || num === 4 || num === 5 || num === 7) role = 'chord';
    return {
      token,
      num,
      semis: BASE_SEMIS[num] + alter,
      label: prettySuffix(token),
      role,
      cn: INTERVAL_CN[token] || '',
    };
  }

  // 按音级字母拼写和弦音（保证 3 音是三度字母、7 音是七度字母……）
  function spell(root, iv) {
    const letter = LETTERS[(LETTERS.indexOf(root[0]) + iv.num - 1) % 7];
    const target = (notePc(root) + iv.semis) % 12;
    const diff = ((target - LETTER_PC[letter] + 18) % 12) - 6;
    if (Math.abs(diff) > 2) return PC_PREFERRED[target];
    return letter + (diff > 0 ? '#'.repeat(diff) : 'b'.repeat(-diff));
  }

  const CATEGORIES = [
    { id: 'triad', name: '三和弦', en: 'Triads' },
    { id: 'sixth', name: '六和弦', en: 'Sixth chords' },
    { id: 'seventh', name: '七和弦', en: 'Seventh chords' },
    { id: 'add', name: '加音和弦', en: 'Added-tone chords' },
    { id: 'ninth', name: '九和弦', en: 'Ninth chords' },
    { id: 'eleventh', name: '十一和弦', en: 'Eleventh chords' },
    { id: 'thirteenth', name: '十三和弦', en: 'Thirteenth chords' },
    { id: 'altered', name: '变化属和弦', en: 'Altered dominants' },
  ];

  const TYPES = [];
  // o: { alt: 展示用别名, al: 解析用别名, opt: 吉他上可省略的音, max: 最多用几根弦 }
  function t(cat, id, suffix, cn, formula, desc, o) {
    o = o || {};
    TYPES.push({
      id, cat, suffix, cn, desc,
      formula,
      intervals: formula.split(' ').map(parseInterval),
      alt: o.alt || [],
      aliases: [suffix].concat(o.alt || [], o.al || []),
      opt: o.opt || [],
      maxStrings: o.max || 6,
      index: TYPES.length,
    });
  }

  // —— 三和弦 ——
  t('triad', 'maj', '', '大三和弦', '1 3 5', '明亮、稳定。大三度在下、小三度在上，是一切和弦的起点。',
    { alt: ['maj', 'M'], al: ['major', 'ma'] });
  t('triad', 'm', 'm', '小三和弦', '1 b3 5', '柔和、忧郁。把大三和弦的三音降半音，小三度在下、大三度在上。',
    { alt: ['min', '-'], al: ['minor', 'mi'] });
  t('triad', 'dim', 'dim', '减三和弦', '1 b3 b5', '紧张、不稳定。两个小三度叠置，常作经过和弦或导和弦。',
    { alt: ['°', 'm♭5'], al: ['o', 'mb5', 'mo5'] });
  t('triad', 'aug', 'aug', '增三和弦', '1 3 #5', '悬浮、梦幻。两个大三度叠置，恰好把八度三等分。',
    { alt: ['+', '♯5'], al: ['#5', '+5', 'M#5'] });
  t('triad', 'sus2', 'sus2', '挂二和弦', '1 2 5', '开阔、空灵。用大二度取代三音，没有大小调色彩。');
  t('triad', 'sus4', 'sus4', '挂四和弦', '1 4 5', '悬而未决。用纯四度取代三音，通常解决回大三和弦。',
    { alt: ['sus'], al: ['4'] });
  t('triad', '5', '5', '强力和弦', '1 5', '只有根音和五音，没有三音。失真音色下最干净有力，摇滚的标配。',
    { al: ['power', 'no3'], max: 3 });
  t('triad', 'b5', '(b5)', '大三减五和弦', '1 3 b5', '大三和弦的五音降半音，带有利底亚式的尖锐色彩。',
    { alt: ['♭5'], al: ['b5', 'Mb5', 'majb5'] });

  // —— 六和弦 ——
  t('sixth', '6', '6', '大六和弦', '1 3 5 6', '在大三和弦上加大六度，温暖复古，常替代大七和弦作主和弦。',
    { alt: ['M6', 'maj6'], al: ['add6'] });
  t('sixth', 'm6', 'm6', '小六和弦', '1 b3 5 6', '小三和弦加大六度，带多利亚调式的明亮忧郁感。',
    { alt: ['min6', '-6'] });
  t('sixth', '69', '6/9', '六九和弦', '1 3 5 6 9', '大六和弦再加九音，饱满而无倾向性，爵士和波萨诺瓦常用的结束和弦。',
    { alt: ['69'], al: ['6add9', 'M6/9', 'maj6/9', 'M69'], opt: ['5'] });
  t('sixth', 'm69', 'm6/9', '小六九和弦', '1 b3 5 6 9', '小六和弦加九音，柔美的小调主和弦色彩。',
    { alt: ['m69'], al: ['min6/9', 'min69', '-69'], opt: ['5'] });

  // —— 七和弦 ——
  t('seventh', '7', '7', '属七和弦', '1 3 5 b7', '大三和弦加小七度。三音与七音构成三全音，强烈倾向解决到主和弦。',
    { alt: ['dom7'], al: ['dom'] });
  t('seventh', 'maj7', 'maj7', '大七和弦', '1 3 5 7', '大三和弦加大七度，柔和、通透、略带都市感，是大调的一级和四级七和弦。',
    { alt: ['M7', 'Δ7'], al: ['ma7', 'major7', 'j7', 'Maj7'] });
  t('seventh', 'm7', 'm7', '小七和弦', '1 b3 5 b7', '小三和弦加小七度，柔和不紧张，是大调的二、三、六级七和弦。',
    { alt: ['min7', '-7'], al: ['mi7'] });
  t('seventh', 'mMaj7', 'mMaj7', '小大七和弦', '1 b3 5 7', '小三和弦加大七度，神秘而略带悬疑，是和声小调的主和弦。',
    { alt: ['m(maj7)', 'mM7'], al: ['mmaj7', 'minmaj7', 'm/maj7', 'm#7', 'minMaj7'] });
  t('seventh', 'dim7', 'dim7', '减七和弦', '1 b3 b5 bb7', '三个小三度叠置，把八度四等分。极度紧张，可向多个方向解决。',
    { alt: ['°7'], al: ['o7'] });
  t('seventh', 'm7b5', 'm7b5', '半减七和弦', '1 b3 b5 b7', '减三和弦加小七度，小调 ii–V–i 中的二级和弦。',
    { alt: ['ø', 'ø7'], al: ['m7-5', 'min7b5', 'halfdim'] });
  t('seventh', '7sus4', '7sus4', '属七挂四和弦', '1 4 5 b7', '属七和弦的三音被四音取代，柔化了属功能的紧张感。',
    { alt: ['7sus'], al: ['sus7'] });
  t('seventh', '7sus2', '7sus2', '属七挂二和弦', '1 2 5 b7', '属七和弦的三音被二音取代，开放而带一点悬浮感。');
  t('seventh', '7b5', '7b5', '属七降五和弦', '1 3 b5 b7', '属七和弦降五音，含两个三全音，是三全音替代的核心色彩。',
    { alt: ['7-5'] });
  t('seventh', '7#5', '7#5', '增七和弦', '1 3 #5 b7', '属七和弦升五音，升五音强烈倾向上行解决。',
    { alt: ['aug7', '+7'], al: ['7+', '7aug', '7+5'] });
  t('seventh', 'maj7#5', 'maj7#5', '增大七和弦', '1 3 #5 7', '增三和弦加大七度，明亮而奇异，旋律小调的三级和弦。',
    { alt: ['augmaj7', '+maj7'], al: ['maj7+', 'M7#5', 'maj7aug', 'augM7'] });
  t('seventh', 'maj7b5', 'maj7b5', '大七降五和弦', '1 3 b5 7', '大七和弦降五音，接近利底亚调式的朦胧色彩。',
    { alt: ['M7♭5'], al: ['M7b5'] });

  // —— 加音和弦 ——
  t('add', 'add9', 'add9', '加九和弦', '1 3 5 9', '大三和弦直接加九音（没有七音），清新明亮，流行歌里无处不在。',
    { alt: ['add2'], al: ['2'] });
  t('add', 'madd9', 'madd9', '小加九和弦', '1 b3 5 9', '小三和弦加九音，九音与小三度相邻半音，细腻伤感。',
    { alt: ['m(add9)'], al: ['madd2', 'minadd9'] });
  t('add', 'add11', 'add11', '加十一和弦', '1 3 5 11', '大三和弦加四（十一）音，三音与四音的半音摩擦带来张力。',
    { alt: ['add4'] });
  t('add', 'madd11', 'madd11', '小加十一和弦', '1 b3 5 11', '小三和弦加四（十一）音，开阔、带民谣与后摇气质。',
    { alt: ['m(add4)'], al: ['madd4'] });

  // —— 九和弦 ——
  t('ninth', '9', '9', '属九和弦', '1 3 5 b7 9', '属七和弦加大九度，放克与布鲁斯的招牌音响。',
    { alt: ['dom9'], opt: ['5'] });
  t('ninth', 'maj9', 'maj9', '大九和弦', '1 3 5 7 9', '大七和弦加九音，丰满、梦幻、非常“高级”。',
    { alt: ['M9', 'Δ9'], al: ['ma9'], opt: ['5'] });
  t('ninth', 'm9', 'm9', '小九和弦', '1 b3 5 b7 9', '小七和弦加九音，柔滑深情，R&B 与 Neo-Soul 的常客。',
    { alt: ['min9', '-9'], opt: ['5'] });
  t('ninth', 'mMaj9', 'mMaj9', '小大九和弦', '1 b3 5 7 9', '小大七和弦加九音，黑色电影式的神秘感。',
    { alt: ['m(maj9)', 'mM9'], al: ['mmaj9', 'minmaj9'], opt: ['5'] });
  t('ninth', '9sus4', '9sus4', '属九挂四和弦', '1 4 5 b7 9', '属九和弦挂四，相当于在根音上叠一个下方大二度的大三和弦（如 B♭/C）。',
    { alt: ['9sus'], opt: ['5'] });
  t('ninth', '7b9', '7b9', '属七降九和弦', '1 3 5 b7 b9', '属七加小九度，阴暗紧张，小调里最典型的属和弦。',
    { alt: ['7-9'], opt: ['5'] });
  t('ninth', '7#9', '7#9', '属七升九和弦', '1 3 5 b7 #9', '大三度与升九音（等同小三度）并存，粗粝又布鲁斯，俗称 Hendrix 和弦。',
    { alt: ['7+9'], opt: ['5'] });
  t('ninth', '9b5', '9b5', '属九降五和弦', '1 3 b5 b7 9', '属九和弦降五音，全音阶色彩。', { alt: ['9-5'] });
  t('ninth', '9#5', '9#5', '属九升五和弦', '1 3 #5 b7 9', '属九和弦升五音，同样来自全音阶。',
    { alt: ['aug9', '+9'], al: ['9+', '9+5'] });

  // —— 十一和弦 ——
  t('eleventh', '11', '11', '属十一和弦', '1 3 5 b7 9 11', '理论上叠到十一度；实际演奏通常省略三音以避开与十一音的小九度冲突。',
    { alt: ['dom11'], opt: ['3', '5', '9'] });
  t('eleventh', 'm11', 'm11', '小十一和弦', '1 b3 5 b7 9 11', '小九和弦加十一音，宽广、现代，十一音与小三度十分融洽。',
    { alt: ['min11', '-11'], opt: ['5', '9'] });
  t('eleventh', 'maj7#11', 'maj7#11', '大七升十一和弦', '1 3 5 7 #11', '大七和弦加升十一音，利底亚调式的标志性音响，明亮而悬浮。',
    { alt: ['M7♯11', 'Δ♯11'], al: ['M7#11', 'maj#11', 'lyd'], opt: ['5'] });
  t('eleventh', '7#11', '7#11', '属七升十一和弦', '1 3 5 b7 #11', '属七和弦加升十一音，来自利底亚属音阶，三全音替代时常用。',
    { alt: ['7+11'], opt: ['5'] });
  t('eleventh', 'maj9#11', 'maj9#11', '大九升十一和弦', '1 3 5 7 9 #11', '大九和弦加升十一音，更饱满的利底亚色彩。',
    { alt: ['M9♯11'], al: ['M9#11'], opt: ['5', '9'] });
  t('eleventh', '9#11', '9#11', '属九升十一和弦', '1 3 5 b7 9 #11', '属九和弦加升十一音，利底亚属音阶的完整展开。',
    { alt: ['9+11'], opt: ['5', '9'] });

  // —— 十三和弦 ——
  t('thirteenth', '13', '13', '属十三和弦', '1 3 5 b7 9 13', '属七和弦叠到十三度（十一音按惯例省略）。吉他上常只弹 1、3、♭7、13。',
    { alt: ['dom13'], opt: ['5', '9'] });
  t('thirteenth', 'maj13', 'maj13', '大十三和弦', '1 3 5 7 9 13', '大九和弦加十三音（省略十一音），极为丰满的主和弦色彩。',
    { alt: ['M13', 'Δ13'], al: ['ma13'], opt: ['5', '9'] });
  t('thirteenth', 'm13', 'm13', '小十三和弦', '1 b3 5 b7 9 11 13', '小七和弦完整叠到十三度，七个音正好构成多利亚音阶。',
    { alt: ['min13', '-13'], opt: ['5', '9', '11'] });
  t('thirteenth', '7b13', '7b13', '属七降十三和弦', '1 3 5 b7 b13', '属七加小十三度，小调属和弦的常见色彩。',
    { alt: ['7-13'], opt: ['5'] });
  t('thirteenth', '13sus4', '13sus4', '属十三挂四和弦', '1 4 5 b7 9 13', '属十三和弦挂四，开放、现代，Herbie Hancock 式的音响。',
    { alt: ['13sus'], opt: ['5', '9'] });
  t('thirteenth', '13b9', '13b9', '属十三降九和弦', '1 3 5 b7 b9 13', '十三音的明亮与降九音的阴暗并存，来自半音–全音减音阶。',
    { alt: ['13-9'], opt: ['5'] });
  t('thirteenth', '13#11', '13#11', '属十三升十一和弦', '1 3 5 b7 9 #11 13', '利底亚属音阶的全部延伸音。',
    { alt: ['13+11'], opt: ['5', '9'] });

  // —— 变化属和弦 ——
  t('altered', '7b5b9', '7b5b9', '属七降五降九和弦', '1 3 b5 b7 b9', '五音、九音同时降低，极度不稳定，迫切需要解决。',
    { alt: ['7-5-9'] });
  t('altered', '7b5#9', '7b5#9', '属七降五升九和弦', '1 3 b5 b7 #9', '降五与升九并存的变化属和弦。', { alt: ['7-5+9'] });
  t('altered', '7#5b9', '7#5b9', '属七升五降九和弦', '1 3 #5 b7 b9', '升五与降九并存，解决到小调主和弦时最有戏剧性。',
    { alt: ['7+5-9'], al: ['aug7b9'] });
  t('altered', '7#5#9', '7#5#9', '属七升五升九和弦', '1 3 #5 b7 #9', '最典型的 “alt” 和弦，来自变化音阶（超级洛克里亚）。',
    { alt: ['7alt', 'alt'], al: ['alt7', 'aug7#9'] });

  // 各和弦类型的英文名与说明
  const TYPE_EN = {
    'maj': ['Major triad', 'Bright and stable. A major third with a minor third on top — the starting point of all harmony.'],
    'm': ['Minor triad', 'Soft and melancholy. Lower the third of a major triad by a semitone: minor third below, major third above.'],
    'dim': ['Diminished triad', 'Tense and unstable. Two stacked minor thirds, often used as a passing or leading-tone chord.'],
    'aug': ['Augmented triad', 'Floating and dreamlike. Two stacked major thirds that split the octave into three equal parts.'],
    'sus2': ['Suspended 2nd', 'Open and airy. A major second replaces the third, so the chord is neither major nor minor.'],
    'sus4': ['Suspended 4th', 'Unresolved. A perfect fourth replaces the third and usually resolves back to the major triad.'],
    '5': ['Power chord', 'Root and fifth only, no third. Clean and punchy under distortion — the staple of rock.'],
    'b5': ['Major triad ♭5', 'A major triad with a lowered fifth, giving it a sharp, Lydian-like edge.'],

    '6': ['Major 6th', 'A major triad plus a major sixth. Warm and vintage; often stands in for the major seventh as a tonic chord.'],
    'm6': ['Minor 6th', 'A minor triad plus a major sixth, with the bright melancholy of the Dorian mode.'],
    '69': ['Major 6/9', 'A major sixth chord with an added ninth. Full and free of tension; a favourite ending chord in jazz and bossa nova.'],
    'm69': ['Minor 6/9', 'A minor sixth chord with an added ninth; a lush colour for the minor tonic.'],

    '7': ['Dominant 7th', 'A major triad plus a minor seventh. The third and seventh form a tritone that pulls strongly toward the tonic.'],
    'maj7': ['Major 7th', 'A major triad plus a major seventh. Soft, clear and a little urban; the I and IV seventh chords of a major key.'],
    'm7': ['Minor 7th', 'A minor triad plus a minor seventh. Mellow and relaxed; the ii, iii and vi seventh chords of a major key.'],
    'mMaj7': ['Minor-major 7th', 'A minor triad plus a major seventh. Mysterious and suspenseful; the tonic chord of harmonic minor.'],
    'dim7': ['Diminished 7th', 'Three stacked minor thirds that split the octave into four equal parts. Extremely tense, and able to resolve in several directions.'],
    'm7b5': ['Half-diminished 7th', 'A diminished triad plus a minor seventh; the ii chord of a minor ii–V–i.'],
    '7sus4': ['Dominant 7th sus4', 'A dominant seventh with the fourth in place of the third, softening the dominant tension.'],
    '7sus2': ['Dominant 7th sus2', 'A dominant seventh with the second in place of the third; open and slightly floating.'],
    '7b5': ['Dominant 7th ♭5', 'A dominant seventh with a lowered fifth. It contains two tritones and is the core colour of tritone substitution.'],
    '7#5': ['Augmented 7th', 'A dominant seventh with a raised fifth, which pulls strongly upward.'],
    'maj7#5': ['Augmented major 7th', 'An augmented triad plus a major seventh. Bright and strange; the III chord of melodic minor.'],
    'maj7b5': ['Major 7th ♭5', 'A major seventh with a lowered fifth; a hazy colour close to the Lydian mode.'],

    'add9': ['Added 9th', 'A major triad with an added ninth and no seventh. Fresh and bright; it is everywhere in pop songs.'],
    'madd9': ['Minor added 9th', 'A minor triad with an added ninth. The ninth sits a semitone below the minor third: delicate and wistful.'],
    'add11': ['Added 11th', 'A major triad with an added fourth (eleventh). The semitone rub between third and fourth creates tension.'],
    'madd11': ['Minor added 11th', 'A minor triad with an added fourth (eleventh). Spacious, with a folk and post-rock feel.'],

    '9': ['Dominant 9th', 'A dominant seventh plus a major ninth; the signature sound of funk and blues.'],
    'maj9': ['Major 9th', 'A major seventh plus a ninth. Rich, dreamy and sophisticated.'],
    'm9': ['Minor 9th', 'A minor seventh plus a ninth. Smooth and soulful; a regular in R&B and neo-soul.'],
    'mMaj9': ['Minor-major 9th', 'A minor-major seventh plus a ninth, with a film-noir sense of mystery.'],
    '9sus4': ['Dominant 9th sus4', 'A dominant ninth with a suspended fourth; the same notes as a major triad a whole step below the root, played over that root (e.g. B♭/C).'],
    '7b9': ['Dominant 7th ♭9', 'A dominant seventh plus a minor ninth. Dark and tense; the classic dominant chord of minor keys.'],
    '7#9': ['Dominant 7th ♯9', 'The major third and the sharp ninth (the same pitch as a minor third) sound together. Gritty and bluesy; known as the Hendrix chord.'],
    '9b5': ['Dominant 9th ♭5', 'A dominant ninth with a lowered fifth; a whole-tone scale colour.'],
    '9#5': ['Dominant 9th ♯5', 'A dominant ninth with a raised fifth, also from the whole-tone scale.'],

    '11': ['Dominant 11th', 'Stacked up to the eleventh in theory; in practice the third is usually left out to avoid a minor-ninth clash with the eleventh.'],
    'm11': ['Minor 11th', 'A minor ninth plus an eleventh. Wide and modern; the eleventh blends well with the minor third.'],
    'maj7#11': ['Major 7th ♯11', 'A major seventh plus a sharp eleventh; the signature sound of the Lydian mode, bright and floating.'],
    '7#11': ['Dominant 7th ♯11', 'A dominant seventh plus a sharp eleventh, from the Lydian dominant scale; common in tritone substitution.'],
    'maj9#11': ['Major 9th ♯11', 'A major ninth plus a sharp eleventh; a fuller Lydian colour.'],
    '9#11': ['Dominant 9th ♯11', 'A dominant ninth plus a sharp eleventh; the Lydian dominant scale fully spelled out.'],

    '13': ['Dominant 13th', 'A dominant seventh stacked up to the thirteenth (the eleventh is left out by convention). On guitar it is often just 1, 3, ♭7 and 13.'],
    'maj13': ['Major 13th', 'A major ninth plus a thirteenth (no eleventh); an extremely rich tonic colour.'],
    'm13': ['Minor 13th', 'A minor seventh stacked all the way to the thirteenth; its seven notes spell out the Dorian scale.'],
    '7b13': ['Dominant 7th ♭13', 'A dominant seventh plus a minor thirteenth; a common dominant colour in minor keys.'],
    '13sus4': ['Dominant 13th sus4', 'A dominant thirteenth with a suspended fourth. Open and modern, in the manner of Herbie Hancock.'],
    '13b9': ['Dominant 13th ♭9', 'The brightness of the thirteenth meets the darkness of the flat ninth; from the half-whole diminished scale.'],
    '13#11': ['Dominant 13th ♯11', 'Every extension of the Lydian dominant scale.'],

    '7b5b9': ['Dominant 7th ♭5♭9', 'Fifth and ninth both lowered. Highly unstable, and in urgent need of resolution.'],
    '7b5#9': ['Dominant 7th ♭5♯9', 'An altered dominant that combines a flat fifth with a sharp ninth.'],
    '7#5b9': ['Dominant 7th ♯5♭9', 'Sharp fifth with flat ninth; at its most dramatic when resolving to a minor tonic.'],
    '7#5#9': ['Dominant 7th ♯5♯9', 'The archetypal “alt” chord, from the altered (super-Locrian) scale.'],
  };
  // 英文名搜索用的词表：7th → seventh / 7，♭5 → flat 5 ……
  const NUM_WORDS = { '2nd': 'second', '4th': 'fourth', '6th': 'sixth', '7th': 'seventh', '9th': 'ninth', '11th': 'eleventh', '13th': 'thirteenth' };
  const EN_EXTRA = { '5': 'fifth', 'm7b5': 'ø', '7#5#9': 'altered alt', 'sus2': 'sus sus2', 'sus4': 'sus sus4', 'add9': 'add', 'add11': 'add', '69': 'six nine', 'm69': 'six nine' };
  function enWords(text) {
    const words = [];
    text.toLowerCase().replace(/♭/g, ' flat ').replace(/♯/g, ' sharp ').split(/[^a-z0-9]+/).forEach((w) => {
      if (!w) return;
      words.push(w);
      if (NUM_WORDS[w]) words.push(NUM_WORDS[w], w.replace(/\D+$/, ''));
    });
    return words;
  }
  TYPES.forEach((x) => {
    x.en = TYPE_EN[x.id][0];
    x.descEn = TYPE_EN[x.id][1];
    x.enWords = enWords(x.en + ' ' + (EN_EXTRA[x.id] || ''));
  });

  const TYPE_BY_ID = {};
  TYPES.forEach((x) => (TYPE_BY_ID[x.id] = x));

  // 解析用别名表
  const ALIAS = new Map();
  const ALIAS_LC = new Map();
  function asciiAlias(a) {
    return a.replace(/♯/g, '#').replace(/♭/g, 'b').replace(/[()]/g, '');
  }
  TYPES.forEach((x) => {
    x.aliases = Array.from(new Set(x.aliases.map(asciiAlias).map(normSuffix)));
    x.aliases.forEach((a) => { if (!ALIAS.has(a)) ALIAS.set(a, x); });
  });
  TYPES.forEach((x) => { const k = x.aliases[0].toLowerCase(); if (!ALIAS_LC.has(k)) ALIAS_LC.set(k, x); });
  TYPES.forEach((x) => x.aliases.forEach((a) => {
    if (a[0] === 'M') return; // 大写 M 表示大调，不能与小写 m 混淆
    const k = a.toLowerCase();
    if (!ALIAS_LC.has(k)) ALIAS_LC.set(k, x);
  }));

  function normalizeInput(s) {
    return s
      .replace(/\s+/g, '')
      .replace(/[♯＃]/g, '#')
      .replace(/♭/g, 'b')
      .replace(/[()（）\[\]]/g, '')
      .replace(/／/g, '/');
  }
  function normSuffix(s) {
    s = s.replace(/[Δ△](?=\d)/g, 'maj').replace(/[Δ△]/g, 'maj7').replace(/ø7?/g, 'm7b5').replace(/[°º]/g, 'dim');
    s = s.replace(/^\+/, 'aug').replace(/^-/, 'm');
    s = s.replace(/(.)-(?=\d)/g, '$1b').replace(/(.)\+(?=\d)/g, '$1#');
    return s;
  }
  function lookupSuffix(s) {
    return ALIAS.get(s) || ALIAS_LC.get(s.toLowerCase()) || null;
  }

  // "Cmaj7" / "f#m7b5" / "Bb9/D" → { root, type, bass }
  function parseChord(input) {
    let s = normalizeInput(String(input || ''));
    if (!s) return null;
    let bass = null;
    const sl = s.lastIndexOf('/');
    if (sl > 0) {
      const b = s.slice(sl + 1);
      if (/^[A-Ga-g](#{1,2}|b{1,2})?$/.test(b)) {
        bass = normalizeRoot(b[0].toUpperCase() + b.slice(1));
        s = s.slice(0, sl);
      }
    }
    const m = /^([A-Ga-g])(#|b)?(.*)$/.exec(s);
    if (!m) return null;
    const L = m[1].toUpperCase();
    let tries = m[2] ? [[L + m[2], m[3]], [L, m[2] + m[3]]] : [[L, m[3]]];
    if (m[2] && !ROOTS.includes(L + m[2])) tries.reverse();
    for (const [r, suf] of tries) {
      const type = lookupSuffix(normSuffix(suf));
      if (type) {
        const root = normalizeRoot(r);
        if (bass && notePc(bass) === notePc(root)) bass = null;
        return { root, type: type.id, bass };
      }
    }
    return null;
  }

  function buildChord(root, typeId, bass) {
    const type = TYPE_BY_ID[typeId] || TYPES[0];
    root = normalizeRoot(root);
    const rootPc = notePc(root);
    const tones = type.intervals.map((iv) => Object.assign({}, iv, {
      pc: (rootPc + iv.semis) % 12,
      name: spell(root, iv),
      optional: type.opt.includes(iv.token),
    }));
    let bassName = null;
    let bassPc = rootPc;
    if (bass && notePc(bass) !== rootPc) {
      bassPc = notePc(bass);
      const hit = tones.find((x) => x.pc === bassPc);
      bassName = hit ? hit.name : normalizeRoot(bass);
    }
    const symbol = root + type.suffix + (bassName ? '/' + bassName : '');
    return {
      id: root + '|' + type.id + '|' + (bassName || ''),
      root, rootPc, type, tones,
      bass: bassName, bassPc,
      symbol,
      pretty: prettyNote(root) + prettySuffix(type.suffix) + (bassName ? '/' + prettyNote(bassName) : ''),
    };
  }

  function typeMatches(rest) {
    if (rest === '') return TYPES.slice();
    const out = TYPES.filter((x) => x.aliases.some((a) => a.startsWith(rest)));
    const lc = rest.toLowerCase();
    TYPES.forEach((x) => {
      if (out.includes(x)) return;
      if (x.aliases.some((a) => a[0] !== 'M' && a.toLowerCase().startsWith(lc))) out.push(x);
    });
    // 完全匹配的排最前，其余按收录顺序
    const exact = lookupSuffix(rest);
    const rank = (x) => (x === exact ? 0 : x.aliases[0].startsWith(rest) ? 1 : 2);
    return out.sort((a, b) => rank(a) - rank(b) || a.index - b.index);
  }

  // 按英文名找和弦类型：输入的每个词都要是名称里某个词的开头
  function nameMatches(text) {
    const q = enWords(String(text).replace(/\bchords?\b/gi, ' ').replace(/#/g, ' sharp ').replace(/(^|\s)b(?=\d)/g, '$1flat '));
    if (!q.length || q.join('').length < 3) return [];
    const hits = TYPES.filter((x) => q.every((w) => x.enWords.some((n) => n.startsWith(w))));
    const full = q.join(' ');
    const rank = (x) => {
      const name = enWords(x.en).join(' ');
      return name === full ? 0 : q.every((w) => x.enWords.includes(w)) ? 1 : 2;
    };
    return hits.sort((a, b) => rank(a) - rank(b) || a.enWords.length - b.enWords.length || a.index - b.index);
  }

  function search(query, curRoot) {
    const out = [];
    const seen = new Set();
    const push = (root, type, bass) => {
      const k = root + '|' + type.id + '|' + (bass || '');
      if (seen.has(k)) return;
      seen.add(k);
      out.push({ root, type: type.id, bass: bass || null });
    };
    const raw = String(query || '').trim();
    if (!raw) return out;

    const exact = parseChord(raw);
    if (exact) push(exact.root, TYPE_BY_ID[exact.type], exact.bass);

    const hasCJK = /[一-鿿]/.test(raw);
    if (hasCJK) {
      const m = /^([A-Ga-g][#b♯♭]?)?\s*(.*)$/.exec(raw);
      const root = m[1] ? normalizeRoot(normalizeInput(m[1][0].toUpperCase() + m[1].slice(1))) : curRoot;
      const q = m[2].replace(/和弦|和|弦/g, '').trim();
      TYPES.forEach((x) => { if (q && x.cn.includes(q)) push(root, x); });
      TYPES.forEach((x) => { if (q && [...q].every((c) => x.cn.includes(c))) push(root, x); });
      return out.slice(0, 14);
    }

    const norm = normalizeInput(raw).replace(/\/$/, '');
    const m = /^([A-Ga-g])(#|b)?(.*)$/.exec(norm);
    if (m) {
      const L = m[1].toUpperCase();
      const tries = m[2] ? [[L + m[2], m[3]], [L, m[2] + m[3]]] : [[L, m[3]]];
      for (const [r, suf] of tries) {
        typeMatches(normSuffix(suf)).forEach((x) => push(normalizeRoot(r), x));
      }
    }
    // 只输入了后缀（如 "m7"、"sus4"、"7"）→ 沿用当前根音
    if (out.length < 14) typeMatches(normSuffix(norm)).forEach((x) => { if (norm) push(curRoot, x); });
    // 英文名（"minor seventh"、"C half diminished"、"dominant 7 flat 9"）
    if (out.length < 14) {
      const rm = /^([A-Ga-g](?:#|b|♯|♭)?)\s+(.+)$/.exec(raw);
      const tries = [[curRoot, raw]];
      if (rm) tries.unshift([normalizeRoot(normalizeInput(rm[1][0].toUpperCase() + rm[1].slice(1))), rm[2]]);
      for (const [r, text] of tries) nameMatches(text).forEach((x) => push(r, x));
    }
    return out.slice(0, 14);
  }

  // 以 root 为主音的顺阶和弦
  function diatonic(root) {
    const mk = (steps, triads, sevenths, numerals) => steps.map((semis, i) => {
      const r = normalizeRoot(spell(root, { num: i + 1, semis }));
      return { numeral: numerals[i], root: r, triad: triads[i], seventh: sevenths[i] };
    });
    return {
      major: mk([0, 2, 4, 5, 7, 9, 11],
        ['maj', 'm', 'm', 'maj', 'maj', 'm', 'dim'],
        ['maj7', 'm7', 'm7', 'maj7', '7', 'm7', 'm7b5'],
        ['Ⅰ', 'ⅱ', 'ⅲ', 'Ⅳ', 'Ⅴ', 'ⅵ', 'ⅶ°']),
      minor: mk([0, 2, 3, 5, 7, 8, 10],
        ['m', 'dim', 'maj', 'm', 'm', 'maj', 'maj'],
        ['m7', 'm7b5', 'maj7', 'm7', 'm7', 'maj7', '7'],
        ['ⅰ', 'ⅱ°', '♭Ⅲ', 'ⅳ', 'ⅴ', '♭Ⅵ', '♭Ⅶ']),
    };
  }

  function structure(chord) {
    const out = [];
    for (let i = 1; i < chord.tones.length; i++) {
      out.push((isEn() ? STEP_EN : STEP_CN)[chord.tones[i].semis - chord.tones[i - 1].semis] || '');
    }
    return out;
  }

  // 全库顺序：先按根音，再按和弦类型
  function neighbor(root, typeId, dir) {
    let ri = ROOTS.indexOf(normalizeRoot(root));
    let ti = TYPE_BY_ID[typeId].index + dir;
    if (ti < 0) { ti = TYPES.length - 1; ri = (ri + ROOTS.length - 1) % ROOTS.length; }
    if (ti >= TYPES.length) { ti = 0; ri = (ri + 1) % ROOTS.length; }
    return { root: ROOTS[ri], type: TYPES[ti].id };
  }

  /* ---------- 反查：由一组音推断和弦 ---------- */

  // 小调类和弦习惯用的根音写法（C♯m、G♯m 比 D♭m、A♭m 常见）
  const PC_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const SHARP_ROOTS = ['G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'G#', 'D#', 'A#'];
  const PC_MINOR = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];

  // pcs：按音高由低到高排列的音级（0–11），第一个是低音。
  // 返回按可能性排序的候选：{ root, type, bass, missing: [省略的音], exact }
  function identify(pcs) {
    const out = [];
    if (!pcs || !pcs.length) return out;
    const bassPc = pcs[0];
    const S = new Set(pcs);
    if (S.size < 2) return out;

    for (let r = 0; r < 12; r++) {
      for (const ty of TYPES) {
        const T = ty.intervals.map((iv) => (r + iv.semis) % 12);
        const tset = new Set(T);
        let outside = 0;
        S.forEach((pc) => { if (!tset.has(pc)) outside++; });
        // 最多允许一个和弦外音，而且它必须是低音（如 C/D）
        if (outside > 1) continue;
        const extraBass = outside === 1;
        if (extraBass && (tset.has(bassPc) || S.size < 4)) continue;

        let ok = true;
        let penalty = 0;
        const missing = [];
        ty.intervals.forEach((iv, i) => {
          if (S.has(T[i])) return;
          missing.push(iv.token);
          if (iv.token === '1') ok = false; // 根音必须在
          else if (ty.opt.includes(iv.token)) penalty += 6;
          else if (iv.token === '5' && ty.intervals.length >= 4) penalty += 9; // 七和弦常省略纯五度
          else ok = false;
        });
        if (!ok) continue;

        let score = 100 - penalty - ty.intervals.length * 1.5 - ty.index * 0.05;
        if (r === bassPc) score += 30; // 低音就是根音：原位，最自然的读法
        else if (extraBass) score -= 25;
        else score -= 5; // 转位

        const minorish = ty.intervals.some((iv) => iv.token === 'b3');
        const root = (minorish ? PC_MINOR : PC_PREFERRED)[r];
        out.push({
          root,
          type: ty.id,
          bass: r === bassPc ? null : (SHARP_ROOTS.includes(root) ? PC_SHARP : PC_PREFERRED)[bassPc],
          missing,
          exact: !missing.length && !extraBass,
          score,
        });
      }
    }
    out.sort((a, b) => b.score - a.score);
    return out.slice(0, 7);
  }

  function intervalName(semis) {
    const k = ((semis % 12) + 12) % 12;
    return isEn() ? (STEP_EN[k] || 'octave') : (STEP_CN[k] || '八度');
  }

  /* ---------- 随界面语言变化的名称 ---------- */

  const typeName = (ty) => (isEn() ? ty.en : ty.cn);
  const typeDesc = (ty) => (isEn() ? ty.descEn : ty.desc);
  const catName = (cat) => (isEn() ? cat.en : cat.name);
  // short：英文用缩写（Min 3rd、Perf 5th），窄屏上公式一行才放得下
  const EN_SHORT = { Major: 'Maj', Minor: 'Min', Perfect: 'Perf', Diminished: 'Dim', Augmented: 'Aug' };
  function toneName(tone, short) {
    if (!isEn()) return INTERVAL_CN[tone.token] || '';
    const n = INTERVAL_EN[tone.token] || '';
    return short ? n.replace(/^[A-Z][a-z]+(?= )/, (w) => EN_SHORT[w] || w) : n;
  }
  // "C 大七和弦" / "C major 7th"
  function chordName(root, ty) {
    const n = typeName(ty);
    return prettyNote(root) + ' ' + (isEn() ? n[0].toLowerCase() + n.slice(1) : n);
  }

  CA.Theory = {
    ROOTS, TYPES, TYPE_BY_ID, CATEGORIES, PC_PREFERRED,
    notePc, prettyNote, prettySuffix, normalizeRoot, spell,
    parseChord, buildChord, search, diatonic, structure, neighbor,
    identify, intervalName,
    typeName, typeDesc, catName, toneName, chordName,
  };
})(typeof window !== 'undefined' ? window : globalThis);
