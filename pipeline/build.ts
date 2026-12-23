// 组装 → 闸门 → apps/web/public/data.json。用法：npm run data:build
import { DatasetSchema } from '@cc/shared';
import { jsonText, sha256, writeIfChanged } from './lib/io.js';
import { assemble } from './assemble.js';
import { withDetails } from './details.js';
import { runGates, staleWarnings } from './validate/gates.js';

const input = assemble();
const issues = runGates(input);
if (issues.length) { console.error(issues.join('\n')); process.exit(1); }
for (const w of staleWarnings(input.registry, input.manifest, new Date())) console.warn(`提示：${w}`);
const base = DatasetSchema.parse(input.dataset);
const ds = DatasetSchema.parse({ ...base, roles: withDetails(base.roles) });
const data = JSON.stringify(ds);
writeIfChanged('apps/web/public/data.json', data);
// 部署后核验用：线上的提交与数据指纹必须等于本次构建
writeIfChanged('apps/web/public/version.json', jsonText({ commit: process.env.GITHUB_SHA ?? 'local', files: { 'data.json': sha256(data) } }));
console.log(`数据校验通过：${ds.skills.length} 技能，${ds.roles.length} 岗位，${ds.salaries.length} 条薪资 → apps/web/public/data.json`);
