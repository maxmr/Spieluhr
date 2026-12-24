import { Uhrwerk } from './walze.js';

/**
 * Verbindet Werk und Ton. Das Werk läuft der Uhr ein Stück voraus und gibt Töne
 * mit exaktem Zeitstempel an die Soundkarte. Das Bild liest den Verlauf verzögert
 * mit und ist dadurch immer genau zu dem Zeitpunkt, den man gerade hört.
 */
export class Spieler {
  constructor(walze, beiTon) {
    this.werk = new Uhrwerk(walze); this.beiTon = beiTon; this.klang = null;
    this.simZeit = 0; this.verlauf = []; this.offen = [];
    this.sicht = { phase: 0, gesamt: 0, tempo: 0 };
  }

  get jetzt() { return this.klang ? this.klang.ctx.currentTime : 0; }

  verbinde(klang) { this.klang = klang; this.simZeit = klang.ctx.currentTime; }

  wechsle(walze) { this.werk.setzeWalze(walze); this.verlauf = []; this.offen = []; this.sicht = { phase: 0, gesamt: 0, tempo: 0 }; this.simZeit = this.jetzt; }

  plane() {
    if (!this.klang || this.klang.ctx.state !== 'running') return;
    const vor = this.jetzt + (document.hidden ? 1.6 : 0.14);
    if (this.simZeit < this.jetzt - 0.05) this.simZeit = this.jetzt; // nach Aussetzern nicht nachholen
    const dt = 0.005;
    while (this.simZeit < vor) {
      this.werk.schritt(dt, (stift, f) => {
        const t = this.simZeit + f * dt + 0.02;
        const lage = (stift.zunge / 18) * 2 - 1;
        this.klang.ton(stift.midi, t, stift.staerke * (0.94 + Math.random() * 0.12), lage);
        this.offen.push({ t, stift });
      });
      this.simZeit += dt;
      this.verlauf.push([this.simZeit + 0.02, this.werk.phase, this.werk.umdrehungen + this.werk.phase, this.werk.tempo]);
    }
  }

  lies() {
    const t = this.jetzt - (this.klang?.ctx.outputLatency || 0);
    let k = 0; while (k < this.verlauf.length - 1 && this.verlauf[k + 1][0] <= t) k++;
    if (k) this.verlauf.splice(0, k);
    if (this.verlauf[0] && this.verlauf[0][0] <= t) { const [, phase, gesamt, tempo] = this.verlauf[0]; this.sicht = { phase, gesamt, tempo }; }
    while (this.offen[0] && this.offen[0].t <= t) this.beiTon(this.offen.shift().stift);
    return this.sicht;
  }
}
