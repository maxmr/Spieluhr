import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// MIT verlangt, dass Urheber und Lizenztext mitgeliefert werden. Der Build wirft Kommentare weg, also kommen sie hier
// wieder hinein, und zwar in den <head>: Nur dort bleiben sie auch in den Geschenk-Dateien erhalten.
function lizenzen() {
  const pakete = Object.keys(JSON.parse(readFileSync('package.json', 'utf8')).dependencies);
  const texte = pakete.map((p) => {
    const { version } = JSON.parse(readFileSync(`node_modules/${p}/package.json`, 'utf8'));
    return `=== ${p} ${version} ===\n${readFileSync(`node_modules/${p}/LICENSE`, 'utf8').trim()}`;
  });
  const text = `This page contains the following open source software:\n\n${texte.join('\n\n')}\n\n${readFileSync('THIRD-PARTY-NOTICES.txt', 'utf8').trim()}`;
  if (text.includes('--')) throw new Error('Lizenztext enthält "--" und würde den HTML-Kommentar beenden');
  return { name: 'lizenzen', apply: 'build', transformIndexHtml: { order: 'post', handler: (html) => html.replace('</title>', () => `</title>\n<!--\n${text}\n-->`) } };
}

// Der Path Tracer bringt zwei Zufallsverfahren nach Shadertoy-Vorlagen mit, deren Lizenz unklar ist. Er benutzt sie nicht
// (RANDOM_TYPE 2 = geschichtete Stichproben), also kommen sie gar nicht erst in die fertige Datei.
function ohneShadertoy() {
  const ersatz = {
    'pcg.glsl.js': "export const pcg_functions = '';",
    'sobol.glsl.js': "export const sobol_common = '', sobol_functions = '', sobol_point_generation = 'vec4 generateSobolPoint( uint i ) { return vec4( 0.0 ); }';",
  };
  return {
    name: 'ohne-shadertoy', apply: 'build', enforce: 'pre',
    transform(code, id) {
      const treffer = /three-gpu-pathtracer\/src\/shader\/rand\/(pcg|sobol)\.glsl\.js$/.exec(id.replaceAll('\\', '/'));
      if (treffer) return { code: ersatz[`${treffer[1]}.glsl.js`], map: null };
    },
    generateBundle(_, dateien) {
      const alles = Object.values(dateien).map((d) => d.code ?? String(d.source)).join('');
      for (const wort of ['pcg4d', 'sobolReverseBits(', 'SOBOL_DIRECTIONS', 'sobolLaineKarras', 'closestPointToTriangle(']) if (alles.includes(wort)) throw new Error(`Shadertoy-Code im Ergebnis: ${wort}`);
    },
  };
}

// Alles in eine einzige HTML-Datei, damit ein Doppelklick genügt
export default defineConfig({ base: './', plugins: [ohneShadertoy(), lizenzen(), viteSingleFile()], build: { target: 'es2022', outDir: 'dist', chunkSizeWarningLimit: 4000 }, optimizeDeps: { include: ['three', 'three-gpu-pathtracer'] } });
