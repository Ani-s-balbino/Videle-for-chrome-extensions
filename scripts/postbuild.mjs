// Copia o manifest e confere que nenhum arquivo do build carrega código remoto.
import { copyFileSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execSync } from 'node:child_process';

execSync('npx vite build --config vite.content.config.ts', { stdio: 'inherit' });
copyFileSync('manifest.json', 'dist/manifest.json');

const walk = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const offenders = walk('dist')
  .filter((p) => p.endsWith('.js'))
  .filter((p) => /import\s*\(\s*["']https?:/.test(readFileSync(p, 'utf8')));
if (offenders.length) {
  console.error('Código remoto encontrado em:', offenders);
  process.exit(1);
}
console.log('dist/ pronto para carregar em chrome://extensions');
