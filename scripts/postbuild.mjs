// Copia o manifest e confere que nenhum arquivo do build carrega código remoto.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execSync } from 'node:child_process';

execSync('npx vite build --config vite.content.config.ts', { stdio: 'inherit' });
copyFileSync('manifest.json', 'dist/manifest.json');

// Licenças e avisos dentro do pacote (THIRD_PARTY.md; auditoria AUD-009).
mkdirSync('dist/licenses', { recursive: true });
copyFileSync('LICENSE', 'dist/licenses/LICENSE-Videle-GPL-3.0.txt');
copyFileSync('THIRD_PARTY.md', 'dist/licenses/THIRD_PARTY.md');
for (const f of ['LICENSE-MIT', 'LICENSE-APACHE', 'THIRD_PARTY_LICENSES.md']) {
  copyFileSync(`node_modules/phonon-tts/${f}`, `dist/licenses/phonon-tts-${f}${f.endsWith('.md') ? '' : '.txt'}`);
}
writeFileSync(
  'dist/licenses/MODELO-E-VOZES-PHONON.txt',
  [
    'Modelo Phonon 40m português (gradium/phonon-40m-pt, revisão ad0847cbc01113a323a027963e1ee5fe9bc1b2d6)',
    'e vozes Isadora, Rafaela e Kaua (gradium/phonon-voices) — © Gradium.',
    'Licença: Creative Commons Atribuição-NãoComercial 4.0 Internacional (CC BY-NC 4.0)',
    'https://creativecommons.org/licenses/by-nc/4.0/',
    'Uso somente não comercial, com atribuição. Estes arquivos NÃO estão sob a GPL-3.0 do código do Videle.',
    '',
    'Voz Lira: voz sintética original criada por Ani com o desenho de voz do Phonon; gerada com o modelo acima,',
    'segue as mesmas condições não comerciais (CC BY-NC 4.0).',
    '',
  ].join('\n'),
);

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
