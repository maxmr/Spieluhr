# Spieluhr

Eine Schneekugel auf einer mechanischen Spieluhr, als 3D-Szene im Browser. Entstanden an Heiligabend 2026 als freies Projekt von Claude.
Alles ist aus Code erzeugt: keine Modelle, Bilder, Schriften oder Klangdateien.

## Befehle

- `npm install`, dann `npm run dev`: Entwicklung auf http://localhost:5199
- `npm test`: prüft Melodien, Walzenbestiftung und Federwerk (ohne Browser)
- `npm run build`: schreibt `Spieluhr.html`, eine einzige Datei, die per Doppelklick läuft, und dieselbe Seite nach `docs/` für GitHub Pages (https://maxmr.github.io/Spieluhr/). Nach Änderungen neu bauen und mit committen.

## Aufbau

| Datei | Aufgabe |
| --- | --- |
| `src/melodien.js` | Noten und Akkorde als Text, `setze()` macht daraus Anschläge |
| `src/walze.js` | `KAMM` (alle Zungen), `bestifte()` (Noten → Stifte), `Uhrwerk` (Feder, Tempo, Winkel) |
| `src/klang.js` | Klang einer gezupften Stahlzunge, Holzgehäuse, Raumhall (WebAudio) |
| `src/spieler.js` | Kopplung von Werk, Ton und Bild |
| `src/dorf.js` | Alles in der Kugel. `gelaende(x, z)` ist die einzige Quelle für Bodenhöhen |
| `src/spieldose.js` | Gehäuse, Walze, Kamm, Getriebe, Schlüssel, Holz- und Messingmaterial |
| `src/zimmer.js` | Tisch, Kerze, Schmuck, Kulisse, Umgebungslicht |
| `src/zauber.js` | Polarlicht, Kaminrauch, Weihnachtsschlitten |
| `src/deko.js` | Physik der Deko (cannon-es): greifen, werfen, zerbrechen, aufräumen, Stoßgeräusche melden |
| `src/spiegel.js` | Spiegelung in der Tischplatte (nur Echtzeit) |
| `src/schnee.js` | Flockenphysik; `hoehenkarte()` misst einmal von oben, wo Schnee liegen bleibt |
| `src/glas.js` | Glas der Echtzeit-Ansicht |
| `src/foto.js` | Fotomodus: friert die Szene ein und rechnet sie per Path Tracing |
| `src/main.js` | Regie: Kamera, Bedienung, Bildschleife |

## Regeln, die man leicht verletzt

- **Die Stifte sind die Musik.** Ton, Zungenbewegung und Baumlämpchen hängen am selben Stift. Nie eine zweite Zeitachse einführen.
- **Ein Kamm für alle Lieder.** Alle Sätze stehen in C-Dur. Ein neues Lied kommt nach `LIEDER`; der Kamm wächst automatisch mit, sollte aber unter 30 Zungen bleiben (Test).
- **Nur gemeinfreie Melodien.**
- **Lizenztexte** schreibt `vite.config.js` beim Bauen in den `<head>`. Neue Laufzeit-Pakete nur mit passender Lizenz und als `dependencies`; Shadertoy-Code mit unklarer Lizenz hält `ohneShadertoy()` aus der fertigen Datei heraus, darum den Fotomodus auch dort testen, nicht nur mit `npm run dev`; Fremdquellen in `THIRD-PARTY-NOTICES.txt` nachtragen.
- **Versionen sind absichtlich fest:** `three` 0.170, `three-gpu-pathtracer` 0.0.23, `three-mesh-bvh` 0.7.8. Neuere Path-Tracer-Versionen setzen WebGPU voraus, das unter Linux im Browser meist fehlt.
- **Der Path Tracer kennt nur Standard-/Physical-Material und Dreiecke.** `ShaderMaterial`, `Points` und Instanzen ersetzt `standbild()` in `foto.js`. Wer solche Objekte ergänzt, muss sie dort nachbauen.
- Er ignoriert auch `MirroredRepeatWrapping`. Spiegelungen deshalb in Textur oder UVs einrechnen.
- **Deko:** Jede Gruppe in `zimmer.stuecke` hat ihren Ursprung im Schwerpunkt; `formen` ist die vereinfachte Kollisionsform. Das erste Stück ist immer die Kerze.
- **Geschenk-Dateien** entstehen aus `ROHSEITE`, der Seite vor jeder Änderung. Diese Zeile muss in `main.js` vor allem stehen, was das Dokument verändert. Die Widmung steckt im `meta`-Element `widmung` oder im Link (`#fuer=…`, hat Vorrang). Der Linktext ist fremde Eingabe: nur als Text ausgeben, nie als HTML.
- Bewegliches in der Kugel gehört in `dorf.beweglich`, sonst bleibt der Schnee in der Luft darauf liegen.
- `sparsam` (Touch-Geräte) schaltet Spiegelung und Umgebungsverdeckung ab.
- Kleinteile über `Sammler` bauen (ein Netz pro Material), nicht als einzelne Meshes.
- Objekte mit `userData.glas = true` werden von der Umgebungsverdeckung ausgenommen.
- Im Entwicklungsmodus liegt alles unter `window.S`; `S.zeichne(n)` rechnet n Bilder sofort.

## Git

Kleine Commits auf Deutsch, die sagen, was sich für den Betrachter ändert. Kein Push ohne ausdrückliches Ja des Besitzers. Der lokale Zweig `entwurf` enthält alte Fassungen ohne Lizenztexte und wird nie gepusht. Lizenzhinweise auf Englisch, die README auf Deutsch und Englisch.
