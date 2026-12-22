import { type Dataset } from '@cc/shared';
export interface Store {
    addEvent(e: {
        sessionId: string;
        type: string;
        at: string;
    }): Promise<void>;
    addFeedback(f: {
        sessionId: string;
        useful: boolean;
        comment?: string;
        at: string;
    }): Promise<void>;
}
export declare class MemoryStore implements Store {
    events: unknown[];
    feedback: unknown[];
    addEvent(e: {
        sessionId: string;
        type: string;
        at: string;
    }): Promise<void>;
    addFeedback(f: {
        sessionId: string;
        useful: boolean;
        comment?: string;
        at: string;
    }): Promise<void>;
}
export declare function createApp(ds: Dataset, store: Store): import("hono/hono-base").HonoBase<import("hono/types").BlankEnv, import("hono/types").BlankSchema, "/api/v1", "/api/v1">;
