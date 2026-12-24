import { LIEDER, setze } from './melodien.js';

/** Der Stimmkamm: jede Tonhöhe, die irgendein Lied braucht, bekommt genau eine Zunge. */
export const KAMM = [...new Set(LIEDER.flatMap((l) => setze(l).noten.map((n) => n.midi)))].sort((a, b) => a - b);

const VORLAUF = 0.6; // Sekunden Drehung, bevor der erste Stift die Zunge erreicht

/** Bestiftung einer Walze. Eine Umdrehung = ein Durchgang des Liedes, phase in [0, 1). */
export function bestifte(lied) {
  const { noten, laenge } = setze(lied);
  const vorlauf = (VORLAUF * lied.bpm) / 60;
  const gesamt = laenge + vorlauf;
  const stifte = noten.map((n) => ({
    phase: (n.schlag + vorlauf) / gesamt,
    zunge: KAMM.indexOf(n.midi),
    midi: n.midi,
    staerke: n.stimme === 'melodie' ? 1 : 0.42,
  }));
  return { lied, stifte, umlauf: (gesamt * 60) / lied.bpm };
}

const weich = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** Federhaus und Walze. Kennt weder Ton noch Bild, nur Kraft und Winkel. */
export class Uhrwerk {
  static MAX = 4; // Umdrehungen bei voll aufgezogener Feder

  constructor(walze) { this.feder = 0; this.gebremst = false; this.setzeWalze(walze); }

  setzeWalze(walze) { this.walze = walze; this.phase = 0; this.umdrehungen = 0; this.naechster = 0; }

  zieheAuf(umdrehungen = 1) {
    this.feder = Math.min(Uhrwerk.MAX, this.feder + umdrehungen);
    this.gebremst = false;
  }

  /** Der Windflügel hält das Tempo konstant, bis die Feder müde wird. */
  get tempo() {
    if (this.gebremst || this.feder <= 0) return 0;
    return 0.14 + 0.86 * weich(this.feder / 0.16);
  }

  /** Dreht um dt Sekunden weiter. Ruft anschlag(stift, bruchteilVonDt) für jeden überstrichenen Stift. */
  schritt(dt, anschlag) {
    const d = Math.min(this.feder, (this.tempo * dt) / this.walze.umlauf);
    if (d <= 0) return;
    const { stifte } = this.walze;
    let von = this.phase;
    let rest = d;
    this.feder -= d;
    while (rest > 0) {
      const teil = Math.min(rest, 1 - von);
      const bis = von + teil;
      while (this.naechster < stifte.length && stifte[this.naechster].phase < bis) {
        const s = stifte[this.naechster++];
        anschlag?.(s, (d - rest + (s.phase - von)) / d);
      }
      rest -= teil;
      von = bis;
      if (von >= 1 - 1e-12) { von = 0; this.naechster = 0; this.umdrehungen++; if (rest < 1e-12) rest = 0; }
    }
    this.phase = von;
  }
}
