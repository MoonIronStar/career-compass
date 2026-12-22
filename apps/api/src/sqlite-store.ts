import { createRequire } from 'node:module';
import type { DatabaseSync as DB } from 'node:sqlite';
import type { Store } from './app.js';

// 用 require 加载：vite/vitest 目前不认识 node:sqlite 这个较新的内置模块
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');

/** 事件与反馈落 SQLite（无个人信息：只有随机 sessionId）。 */
export class SqliteStore implements Store {
  private db: DB;
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, session_id TEXT NOT NULL, type TEXT NOT NULL, at TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS events_session ON events(session_id);
      CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY, session_id TEXT NOT NULL UNIQUE, useful INTEGER NOT NULL, comment TEXT, at TEXT NOT NULL);
    `);
  }
  async addEvent(e: { sessionId: string; type: string; at: string }) {
    this.db.prepare('INSERT INTO events (session_id, type, at) VALUES (?, ?, ?)').run(e.sessionId, e.type, e.at);
  }
  async addFeedback(f: { sessionId: string; useful: boolean; comment?: string; at: string }) {
    // 同一会话只保留最新一次反馈，避免刷数
    this.db.prepare('INSERT INTO feedback (session_id, useful, comment, at) VALUES (?, ?, ?, ?) ON CONFLICT(session_id) DO UPDATE SET useful=excluded.useful, comment=excluded.comment, at=excluded.at')
      .run(f.sessionId, f.useful ? 1 : 0, f.comment ?? null, f.at);
  }
  /** 指标：完成率 = 看到差距清单（gap_viewed）的会话 / 有 started 事件的会话；满意度 = useful / 全部反馈 */
  metrics() {
    const one = (sql: string) => (this.db.prepare(sql).get() as { n: number }).n;
    const started = one("SELECT COUNT(DISTINCT session_id) n FROM events WHERE type='started'");
    const completed = one("SELECT COUNT(DISTINCT e.session_id) n FROM events e WHERE e.type='gap_viewed' AND e.session_id IN (SELECT session_id FROM events WHERE type='started')");
    const fb = one('SELECT COUNT(*) n FROM feedback'); const useful = one('SELECT COUNT(*) n FROM feedback WHERE useful=1');
    return { started, completed, completionRate: started ? completed / started : null, feedback: fb, useful, satisfaction: fb ? useful / fb : null };
  }
}
