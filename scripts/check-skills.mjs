import * as fs from 'node:fs';
import * as path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const SKILLS = path.join(ROOT, '.claude', 'skills');
const errors = [];
const cited = new Set();

const names = fs
  .readdirSync(SKILLS, { withFileTypes: true })
  .filter((d) => d.isDirectory() && d.name.startsWith('uiforge-'))
  .map((d) => d.name);
const rootScripts = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).scripts;
const errorsSource = fs.readFileSync(path.join(ROOT, 'packages/contracts/src/errors.ts'), 'utf8');
const router = fs.readFileSync(path.join(SKILLS, 'uiforge-mode', 'SKILL.md'), 'utf8');

const read = (file) => fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n');

for (const name of names) {
  const text = read(path.join(SKILLS, name, 'SKILL.md'));
  const fail = (message) => errors.push(`${name}: ${message}`);

  const frontmatter = text.match(/^---\n([\s\S]*?)\n---\n/)?.[1] ?? '';
  if (!frontmatter.includes(`name: ${name}\n`)) fail('frontmatter name does not match its folder');
  if (!/^description: ".+"$/m.test(frontmatter)) fail('missing quoted description');
  if (name !== 'uiforge-mode' && !router.includes(`**${name}**`))
    fail('not routed by uiforge-mode');

  const refs = path.join(SKILLS, name, 'references');
  if (!fs.existsSync(refs)) continue;
  for (const ref of fs.readdirSync(refs)) {
    if (!text.includes(`](references/${ref})`)) fail(`does not link references/${ref}`);
  }
}

const files = fs
  .readdirSync(SKILLS, { recursive: true })
  .filter((f) => f.startsWith('uiforge-') && f.endsWith('.md'));

for (const rel of files) {
  const file = path.join(SKILLS, rel);
  const text = read(file);
  const fail = (message) => errors.push(`${rel}: ${message}`);

  for (const [, target] of text.matchAll(/\]\(([^)#]+)\)/g)) {
    const resolved = path.resolve(path.dirname(file), target);
    if (!fs.existsSync(resolved)) fail(`broken link ${target}`);
    cited.add(resolved);
  }
  for (const [, ref] of text.matchAll(/\*\*(uiforge-[a-z-]+)\*\*/g)) {
    if (!names.includes(ref)) fail(`unknown skill ${ref}`);
  }
  for (const [, script] of text.matchAll(/pnpm ((?:test|format):[a-z]+|build|typecheck|lint)\b/g)) {
    if (!rootScripts[script]) fail(`unknown script pnpm ${script}`);
  }
  for (const [code] of text.matchAll(/\bERR_[A-Z_]+/g)) {
    if (!errorsSource.includes(`${code}:`)) fail(`unknown error code ${code}`);
  }
}

for (const dir of ['docs/architecture', 'docs/engineering']) {
  for (const doc of fs.readdirSync(path.join(ROOT, dir))) {
    if (!cited.has(path.join(ROOT, dir, doc))) errors.push(`${dir}/${doc}: no skill cites it`);
  }
}

if (errors.length > 0) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(`${names.length} skills checked, every doc in docs/ is cited.`);
