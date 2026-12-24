// Alle Sätze stehen in C-Dur, damit EIN Stimmkamm für alle Walzen reicht,
// so wie bei einer echten Spieluhr mit Wechselwalzen.
// Noten: "G5:1.5" = Tonhöhe:Dauer in Schlägen, "-:1" = Pause.

const STUFE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const midi = (name) => {
  const m = /^([A-G])(\d)$/.exec(name);
  if (!m) throw new Error(`Unbekannte Note: ${name}`);
  return STUFE[m[1]] + 12 * (Number(m[2]) + 1);
};

// Weite Lage: Bass, Mittelstimme, Oberstimme der Begleitung
const AKKORD = {
  C: ['C4', 'G4', 'E5'],
  F: ['C4', 'A4', 'F5'],
  G: ['B3', 'G4', 'D5'],
  G7: ['B3', 'F4', 'D5'],
  Am: ['C4', 'A4', 'E5'],
  Dm: ['D4', 'A4', 'F5'],
};

const wdh = (s, n = 2) => Array(n).fill(s).join(' ');

const stille = 'G5:1.5 A5:.5 G5:1 E5:3';
const hirten = 'A5:2 A5:1 C6:1.5 B5:.5 A5:1 ' + stille;

const tanneA = 'C6:.75 C6:.25 C6:1.5 D6:.5 E6:.75 E6:.25 E6:1.5 E6:.5 D6:.5 E6:.5 F6:1 B5:1 D6:1 C6:1';
const tanneB = 'G6:.5 E6:.5 A6:1.5 G6:.5 G6:.5 F6:.5 F6:1.5 F6:.5 F6:.5 D6:.5 G6:1.5 F6:.5 F6:.5 E6:.5 E6:1.5';

const kinder = 'G5:1 E5:.5 G5:.5 G5:1 E5:.5 G5:.5 F5:1 D5:.5 F5:.5 E5:1.5';

export const LIEDER = [
  {
    id: 'stille-nacht',
    titel: 'Stille Nacht',
    urheber: 'Franz Xaver Gruber',
    jahr: 1818,
    bpm: 112, // Achtel im 6/8-Takt
    takt: 6,
    auftakt: 0,
    melodie: [
      wdh(stille), 'D6:2 D6:1 B5:3 C6:2 C6:1 G5:3', wdh(hirten),
      'D6:2 D6:1 F6:1.5 D6:.5 B5:1 C6:3 E6:3',
      'C6:1.5 G5:.5 E5:1 G5:1.5 F5:.5 D5:1 C5:6',
    ].join(' '),
    akkorde: 'C:6 C:6 G:6 C:6 F:6 C:6 F:6 C:6 G7:6 C:6 C:3 G7:3 C:6',
    muster: [0, 1, 2, 1, 2, 1],
    raster: 1,
  },
  {
    id: 'o-tannenbaum',
    titel: 'O Tannenbaum',
    urheber: 'Volksweise, Text Ernst Anschütz',
    jahr: 1824,
    bpm: 92,
    takt: 3,
    auftakt: 0.5,
    melodie: ['G5:.5', tanneA, '-:.5 G5:.5', tanneA, '-:.5 G6:.5', tanneB, 'G5:.5', tanneA].join(' '),
    akkorde: 'C:3 Am:3 Dm:2 G7:1 C:3 C:3 Am:3 Dm:2 G7:1 C:3 C:1 F:2 G7:3 G7:3 C:3 C:3 Am:3 Dm:2 G7:1 C:3',
    muster: [0, 1, 2, 1, 2, 1],
    raster: 0.5,
  },
  {
    id: 'ihr-kinderlein',
    titel: 'Ihr Kinderlein, kommet',
    urheber: 'Johann Abraham Peter Schulz',
    jahr: 1794,
    bpm: 76,
    takt: 2,
    auftakt: 0.5,
    melodie: [
      'G5:.5', kinder, 'G5:.5', kinder,
      'E5:.5 D5:1 D5:.5 D5:.5 F5:1 F5:.5 F5:.5 E5:1 E5:.5 E5:.5 A5:1.5',
      'A5:.5 G5:1 G5:.5 G5:.5 C6:1 G5:.5 E5:.5 G5:1 F5:.5 D5:.5 C5:1.5',
    ].join(' '),
    akkorde: 'C:2 C:2 G7:2 C:2 C:2 C:2 G7:2 C:2 G:2 G7:2 C:2 F:2 C:2 C:2 G7:2 C:2',
    muster: [0, 1, 2, 1],
    raster: 0.5,
  },
];

const lies = (text) => text.trim().split(/\s+/).map((t) => {
  const [name, dauer] = t.split(':');
  return [name, Number(dauer)];
});

/** Wandelt ein Lied in Anschläge { schlag, midi, stimme } um, dazu die Gesamtlänge in Schlägen. */
export function setze(lied) {
  const noten = new Map(); // "schlag|midi" -> Note, verhindert doppelte Stifte
  let t = 0;
  for (const [name, dauer] of lies(lied.melodie)) {
    if (name !== '-') {
      const n = { schlag: t, midi: midi(name), stimme: 'melodie' };
      noten.set(`${t}|${n.midi}`, n);
    }
    t += dauer;
  }
  const ende = t;

  t = lied.auftakt;
  for (const [name, dauer] of lies(lied.akkorde)) {
    const lage = AKKORD[name];
    for (let i = 0; i * lied.raster < dauer - 1e-9; i++) {
      const schlag = t + i * lied.raster;
      if (schlag > ende - lied.takt / 2 - 1e-9) break; // Schlussakkord ausklingen lassen
      const ton = midi(lage[lied.muster[i % lied.muster.length]]);
      const belegt = [...noten.values()].some((n) => n.midi === ton && Math.abs(n.schlag - schlag) < 0.45);
      if (!belegt) noten.set(`${schlag}|${ton}`, { schlag, midi: ton, stimme: 'begleitung' });
    }
    t += dauer;
  }
  const akkordEnde = t;

  // Ein Takt Leerlauf: Hier hat die Walze ihre stiftfreie Naht.
  const laenge = Math.max(ende, akkordEnde) + lied.takt;
  return {
    noten: [...noten.values()].sort((a, b) => a.schlag - b.schlag || a.midi - b.midi),
    laenge, melodieEnde: ende, akkordEnde,
  };
}
