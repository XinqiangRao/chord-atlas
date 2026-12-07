/* 声音：吉他用 Karplus-Strong 拨弦合成，钢琴用谐波加法合成。全部在浏览器里实时生成，不依赖任何音频文件。 */
(function (G) {
  'use strict';
  const CA = (G.CA = G.CA || {});

  let ctx = null;
  let out = null;
  let pianoWave = null;
  const ksCache = new Map();

  function ensure() {
    if (!ctx) {
      const AC = G.AudioContext || G.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      out = ctx.createGain();
      out.gain.value = 0.85;
      out.connect(comp);
      comp.connect(ctx.destination);
    }
    // 浏览器只允许在用户点击之后出声；被拒绝时保持静音，不报错
    if (ctx.state === 'suspended') {
      try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* 忽略 */ }
    }
    return ctx;
  }
  const freq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

  function ksBuffer(midi) {
    if (ksCache.has(midi)) return ksCache.get(midi);
    const sr = ctx.sampleRate;
    const f = freq(midi);
    const N = Math.max(2, Math.round(sr / f - 0.5));
    const len = Math.floor(sr * 3);
    const buf = ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    // 激励：略经低通的噪声，模拟指弹的柔和起音
    let prev = 0;
    for (let i = 0; i < N; i++) {
      const w = Math.random() * 2 - 1;
      prev = 0.5 * w + 0.5 * prev;
      d[i] = prev;
    }
    const decay = f < 180 ? 0.9955 : f < 400 ? 0.997 : 0.9982;
    for (let i = N; i < len; i++) {
      const a = d[i - N];
      const b = i - N - 1 >= 0 ? d[i - N - 1] : a;
      d[i] = decay * 0.5 * (a + b);
    }
    const fade = Math.floor(sr * 0.08);
    for (let i = 0; i < fade; i++) d[len - 1 - i] *= i / fade;
    // 平均滤波带来半个采样的额外延迟，用播放速率把音高校准
    const res = { buf, rate: (f * (N + 0.5)) / sr };
    ksCache.set(midi, res);
    return res;
  }

  function pluck(midi, when, gain) {
    const k = ksBuffer(midi);
    const src = ctx.createBufferSource();
    src.buffer = k.buf;
    src.playbackRate.value = k.rate;
    const g = ctx.createGain();
    g.gain.value = gain;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 5200;
    src.connect(lp);
    lp.connect(g);
    g.connect(out);
    src.start(when);
  }

  // midis: 由低到高；gap: 相邻两弦的间隔（秒）
  function guitar(midis, gap) {
    try {
      if (!ensure()) return;
      const t0 = ctx.currentTime + 0.03;
      midis.forEach((m, i) => pluck(m, t0 + i * gap, 0.34));
    } catch (e) { /* 无法出声时只保留动画 */ }
  }

  function key(midi, when, dur, gain) {
    if (!pianoWave) {
      const real = new Float32Array([0, 0, 0, 0, 0, 0, 0, 0, 0]);
      const imag = new Float32Array([0, 1, 0.52, 0.28, 0.16, 0.09, 0.05, 0.03, 0.015]);
      pianoWave = ctx.createPeriodicWave(real, imag);
    }
    const f = freq(midi);
    const g = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(9000, f * 9), when);
    lp.frequency.exponentialRampToValueAtTime(Math.max(600, f * 2.2), when + dur * 0.6);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(gain, when + 0.008);
    g.gain.exponentialRampToValueAtTime(gain * 0.35, when + 0.28);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    [0, 4].forEach((cents) => {
      const o = ctx.createOscillator();
      o.setPeriodicWave(pianoWave);
      o.frequency.value = f;
      o.detune.value = cents;
      o.connect(lp);
      o.start(when);
      o.stop(when + dur + 0.05);
    });
    lp.connect(g);
    g.connect(out);
  }

  function piano(midis, gap) {
    try {
      if (!ensure()) return;
      const t0 = ctx.currentTime + 0.03;
      const gain = 0.5 / Math.sqrt(Math.max(1, midis.length));
      midis.forEach((m, i) => key(m, t0 + i * gap, m < 50 ? 3 : 2.4, gain));
    } catch (e) { /* 无法出声时只保留动画 */ }
  }

  CA.Sound = { guitar, piano, unlock: ensure };
})(typeof window !== 'undefined' ? window : globalThis);
