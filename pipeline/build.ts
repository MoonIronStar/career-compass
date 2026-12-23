// 组装 → 闸门 → apps/web/public/data/（index.json + occ/<id>.<hash>.json）。用法：npm run data:build
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { at, jsonText, sha256, writeIfChanged } from './lib/io.js';
import { assemble } from './assemble.js';
import { runGates, staleWarnings } from './validate/gates.js';
import { loadTranslations } from './translations.js';

const input = assemble();
const issues = runGates(input);
if (issues.length) { console.error(issues.slice(0, 100).join('\n')); console.error(`共 ${issues.length} 个问题`); process.exit(1); }
for (const w of staleWarnings(input.registry, input.manifest, new Date())) console.warn(`提示：${w}`);

const out = 'apps/web/public/data';
rmSync(at(out), { recursive: true, force: true });
mkdirSync(at(`${out}/occ`), { recursive: true });
const files: Record<string, string> = {};
const write = (path: string, content: string) => { writeFileSync(at(`apps/web/public/${path}`), content); return sha256(content); };
const index = JSON.stringify(input.index);
files['data/index.json'] = write('data/index.json', index);
const hashes = new Map(input.index.occupations.map((o) => [o.id, o.hash]));
input.details.forEach((d, i) => {
  const path = `data/occ/${d.id}.${hashes.get(d.id)}.json`;
  const h = write(path, JSON.stringify(d));
  if (i % 100 === 0) files[path] = h; // 线上核验抽查用
});
// 任务与概述的中文整理翻译：单独一个文件，按 OSCA 码取；原文变了的自动不带
files['data/task-zh.json'] = write('data/task-zh.json', JSON.stringify(loadTranslations(input.details)));
// 部署后核验用：线上的提交与数据指纹必须等于本次构建
writeIfChanged('apps/web/public/version.json', jsonText({ commit: process.env.GITHUB_SHA ?? 'local', files }));

const grades = input.index.occupations.reduce<Record<string, number>>((n, o) => ({ ...n, [o.grade]: (n[o.grade] ?? 0) + 1 }), {});
console.log(`数据校验通过：${input.index.occupations.length} 职业（分档 ${Object.entries(grades).sort().map(([g, n]) => `${g}:${n}`).join(' ')}），${input.index.skills.length} 技能；索引 gzip ${gzipSync(index).length} 字节 → ${out}/`);
