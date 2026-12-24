// Klang einer Stahlzunge: Grundton plus die unharmonischen Obertöne eines
// einseitig eingespannten Stabes (Verhältnisse 1 : 6,27 : 17,55) und ein
// hauchfeines Klicken, wenn der Stift die Zunge loslässt.

const frequenz = (m) => 440 * 2 ** ((m - 69) / 12);

export function zupfe(midi, rate) {
  const f = frequenz(midi);
  const hoch = (midi - 59) / 36; // 0 = tiefste, 1 = höchste Zunge
  const nachhall = 2.6 - 1.5 * hoch;
  const laenge = Math.floor(rate * Math.min(3.4, nachhall * 1.9));
  const daten = new Float32Array(laenge);
  const teiltoene = [
    [1, 1, nachhall * 0.42],
    [1.0016, 0.35, nachhall * 0.5], // leichte Schwebung
    [2.003, 0.16, 0.34],
    [3.01, 0.05, 0.2],
    [6.27, 0.13, 0.085],
    [17.55, 0.035, 0.02],
  ];
  for (const [verh, amp, tau] of teiltoene) {
    const w = (2 * Math.PI * f * verh) / rate;
    if (w > Math.PI * 0.9) continue;
    const k = Math.exp(-1 / (tau * rate));
    let e = amp;
    for (let i = 0; i < laenge; i++) { daten[i] += Math.sin(w * i) * e; e *= k; }
  }
  let r = midi * 7919;
  const klick = Math.floor(rate * 0.004);
  for (let i = 0; i < klick; i++) {
    r = (r * 16807) % 2147483647;
    daten[i] += (r / 1073741823.5 - 1) * 0.09 * (1 - i / klick) ** 2;
  }
  const an = rate * 0.0012;
  const aus = rate * 0.15;
  for (let i = 0; i < laenge; i++) daten[i] *= Math.min(1, i / an, (laenge - i) / aus);
  return daten;
}

function raum(ctx, sekunden) {
  const n = Math.floor(ctx.sampleRate * sekunden);
  const b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let tief = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      // Der Raum schluckt Höhen mit der Zeit immer stärker
      const a = 0.75 - 0.62 * t;
      tief += a * ((Math.random() * 2 - 1) - tief);
      d[i] = tief * (1 - t) ** 3.2 * Math.min(1, i / (0.012 * ctx.sampleRate));
    }
  }
  return b;
}

export class Klang {
  constructor(ctx = new AudioContext({ latencyHint: 'interactive' })) {
    this.ctx = ctx;
    this.puffer = new Map();
    const begrenzer = new DynamicsCompressorNode(ctx, { threshold: -10, ratio: 5, attack: 0.004, release: 0.25 });
    this.summe = new GainNode(ctx, { gain: 0.85 });
    this.summe.connect(begrenzer).connect(ctx.destination);

    this.eingang = new GainNode(ctx, { gain: 0.3 });
    // Holzgehäuse: ein warmer Buckel, die schärfsten Höhen gedämpft
    const holz = new BiquadFilterNode(ctx, { type: 'peaking', frequency: 420, Q: 0.8, gain: 3.5 });
    const hoehen = new BiquadFilterNode(ctx, { type: 'highshelf', frequency: 5200, gain: -5 });
    this.eingang.connect(holz).connect(hoehen).connect(this.summe);
    const hall = new ConvolverNode(ctx, { buffer: raum(ctx, 2.6) });
    hoehen.connect(hall).connect(new GainNode(ctx, { gain: 0.42 })).connect(this.summe);
  }

  ton(midi, wann, staerke, lage = 0) {
    let b = this.puffer.get(midi);
    if (!b) {
      const daten = zupfe(midi, this.ctx.sampleRate);
      b = this.ctx.createBuffer(1, daten.length, this.ctx.sampleRate);
      b.copyToChannel(daten, 0);
      this.puffer.set(midi, b);
    }
    const q = new AudioBufferSourceNode(this.ctx, { buffer: b });
    q.connect(new GainNode(this.ctx, { gain: staerke }))
      .connect(new StereoPannerNode(this.ctx, { pan: lage * 0.45 }))
      .connect(this.eingang);
    q.start(Math.max(wann, this.ctx.currentTime));
  }

  /** Anstoßen der Deko. art: glas, kerze, holz, keks, zweig, bruch */
  stoss(art, kraft, lage = 0) {
    const { ctx } = this, t = ctx.currentTime;
    if (t - (this.letzter ?? 0) < 0.03 && art !== 'bruch') return; this.letzter = t;
    const pan = new StereoPannerNode(ctx, { pan: Math.max(-0.8, Math.min(0.8, lage)) }); pan.connect(this.summe);
    const hin = new GainNode(ctx, { gain: 0.5 }); pan.connect(hin); hin.connect(this.eingang);
    const kling = (f, laut, dauer, wann = 0) => {
      const o = new OscillatorNode(ctx, { frequency: f }), g = new GainNode(ctx, { gain: 0 });
      g.gain.setValueAtTime(0, t + wann); g.gain.linearRampToValueAtTime(laut, t + wann + 0.001); g.gain.exponentialRampToValueAtTime(0.0001, t + wann + dauer);
      o.connect(g).connect(pan); o.start(t + wann); o.stop(t + wann + dauer);
    };
    const rausch = (f, q, laut, dauer, typ = 'lowpass') => {
      const n = Math.floor(ctx.sampleRate * dauer), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp((-6 * i) / n);
      const s = new AudioBufferSourceNode(ctx, { buffer: b });
      s.connect(new BiquadFilterNode(ctx, { type: typ, frequency: f, Q: q })).connect(new GainNode(ctx, { gain: laut })).connect(pan); s.start(t);
    };
    const k = kraft ** 1.4;
    if (art === 'glas') { const f = 2100 + Math.random() * 500; kling(f, 0.09 * k, 0.32); kling(f * 1.72, 0.06 * k, 0.2); kling(f * 2.6, 0.035 * k, 0.1); rausch(420, 1, 0.35 * k, 0.05); }
    else if (art === 'kerze') { rausch(190, 1.2, 1.3 * k, 0.13); kling(910, 0.05 * k, 0.5); kling(1490, 0.03 * k, 0.35); }
    else if (art === 'holz') rausch(900, 2.4, 0.9 * k, 0.05, 'bandpass');
    else if (art === 'keks') rausch(520, 1.4, 0.7 * k, 0.06);
    else if (art === 'zweig') rausch(5200, 0.7, 0.1 * k, 0.16, 'bandpass');
    else if (art === 'bruch') { rausch(3800, 0.6, 0.5, 0.22, 'highpass'); for (let i = 0; i < 26; i++) kling(2400 + Math.random() * 6200, 0.05 * Math.random(), 0.08 + Math.random() * 0.22, Math.random() ** 2 * 0.75); }
  }

  /** Sperrklinke beim Aufziehen */
  ratsche(anzahl = 9, abstand = 0.085) {
    const { ctx } = this;
    const n = Math.floor(ctx.sampleRate * 0.03);
    const b = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (n * 0.12));
    for (let i = 0; i < anzahl; i++) {
      const q = new AudioBufferSourceNode(ctx, { buffer: b, playbackRate: 0.9 + Math.random() * 0.2 });
      const f = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 2300, Q: 2.2 });
      q.connect(f).connect(new GainNode(ctx, { gain: 0.35 })).connect(this.summe);
      q.start(ctx.currentTime + 0.02 + i * abstand);
    }
  }
}
