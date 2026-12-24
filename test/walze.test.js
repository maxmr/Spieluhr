import test from 'node:test';
import assert from 'node:assert/strict';
import { LIEDER, setze } from '../src/melodien.js';
import { KAMM, Uhrwerk, bestifte } from '../src/walze.js';

for (const lied of LIEDER) {
  test(`${lied.titel}: Melodie und Begleitung sind gleich lang und taktrein`, () => {
    const s = setze(lied);
    const abweichung = Math.abs(s.melodieEnde - s.akkordEnde);
    assert.ok(abweichung <= 1, `Melodie ${s.melodieEnde}, Akkorde ${s.akkordEnde}`);
    assert.equal((s.akkordEnde - lied.auftakt) % lied.takt, 0);
  });

  test(`${lied.titel}: jede Note hat eine Zunge, kein Stift trifft eine noch angehobene Zunge`, () => {
    const w = bestifte(lied);
    const letzte = new Map();
    for (const s of w.stifte) {
      assert.ok(s.zunge >= 0 && s.phase > 0 && s.phase < 1);
      const vorher = letzte.get(s.zunge);
      if (vorher !== undefined) assert.ok((s.phase - vorher) * w.umlauf > 0.12, `Zunge ${s.zunge} zu schnell`);
      letzte.set(s.zunge, s.phase);
    }
  });

  test(`${lied.titel}: zwei Umdrehungen schlagen jeden Stift genau zweimal an, in Reihenfolge`, () => {
    const w = bestifte(lied);
    const u = new Uhrwerk(w);
    u.zieheAuf(2);
    const folge = [];
    for (let i = 0; i < 1e6 && u.feder > 0; i++) {
      u.schritt(0.005, (s, f) => { assert.ok(f >= 0 && f <= 1); folge.push(s); });
    }
    assert.deepEqual(folge, [...w.stifte, ...w.stifte]);
  });
}

test('Die Feder wird zum Schluss langsamer und bleibt stehen', () => {
  const u = new Uhrwerk(bestifte(LIEDER[0]));
  u.zieheAuf(1);
  assert.equal(u.tempo, 1);
  u.feder = 0.05;
  assert.ok(u.tempo > 0 && u.tempo < 0.5);
  u.feder = 0;
  assert.equal(u.tempo, 0);
});

test('Die Feder lässt sich nicht überdrehen, und die Bremse hält', () => {
  const u = new Uhrwerk(bestifte(LIEDER[1]));
  u.zieheAuf(99);
  assert.equal(u.feder, Uhrwerk.MAX);
  u.gebremst = true;
  u.schritt(1);
  assert.equal(u.phase, 0);
});

test('Der Kamm bleibt baubar', () => assert.ok(KAMM.length <= 30, `${KAMM.length} Zungen`));
