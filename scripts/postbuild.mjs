// Copia o manifest e confere que nenhum arquivo do build carrega código remoto.
import { copyFileSync, existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execSync } from 'node:child_process';

execSync('npx vite build --config vite.content.config.ts', { stdio: 'inherit' });
copyFileSync('manifest.json', 'dist/manifest.json');

// Pastas ocultas copiadas de public/ (ex.: .cache/ do download do Hugging Face) não vão para o pacote.
// Apaga só a cópia em dist/; os arquivos em public/ não são tocados.
const dotDirs = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (!statSync(p).isDirectory()) return [];
    return f.startsWith('.') ? [p] : dotDirs(p);
  });
for (const d of dotDirs('dist')) {
  rmSync(d, { recursive: true, force: true });
  console.warn(`Removido do pacote (pasta oculta): ${d}`);
}

// Modelo Phonon incluído: avisa se faltar algum arquivo do catálogo (a pasta public/models não vai para o git).
const phononDir = 'dist/models/phonon/pt';
const expected = ['config.json', 'tokenizer.json', 'model.q8.gguf'];
const catalog = readFileSync('src/phonon/catalog.ts', 'utf8');
for (const m of catalog.matchAll(/file: '([^']+)'/g)) expected.push(m[1]);
const missing = expected.filter((f) => !existsSync(join(phononDir, f)));
if (missing.length) console.warn(`Aviso: modelo Phonon incluído incompleto; faltam em ${phononDir}: ${missing.join(', ')}`);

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
