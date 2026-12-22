// 成功标准指标：完成率 ≥60%、满意度 ≥70%（种子用户，约 3 个月）。用法：DB_PATH=var/cc.db npm run metrics
import { SqliteStore } from '../apps/api/src/sqlite-store.js';
const m = new SqliteStore(process.env.DB_PATH ?? 'var/cc.db').metrics();
const pct = (x: number | null) => (x == null ? '—' : `${(x * 100).toFixed(1)}%`);
console.log(`开始 ${m.started}，走完 ${m.completed}，完成率 ${pct(m.completionRate)}（目标 ≥60%）`);
console.log(`反馈 ${m.feedback}，有用 ${m.useful}，满意度 ${pct(m.satisfaction)}（目标 ≥70%）`);
if (m.started < 30) console.log('提示：样本不足 30，数字仅供参考');
