import { z } from 'zod';
export declare const SourceSchema: z.ZodObject<{
    url: z.ZodString;
    note: z.ZodOptional<z.ZodString>;
    retrievedAt: z.ZodString;
}, "strip", z.ZodTypeAny, {
    url: string;
    retrievedAt: string;
    note?: string | undefined;
}, {
    url: string;
    retrievedAt: string;
    note?: string | undefined;
}>;
export declare const SalarySchema: z.ZodEffects<z.ZodObject<{
    median: z.ZodNumber;
    mean: z.ZodOptional<z.ZodNumber>;
    p25: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    p75: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    /** 区间拟合不过关（TVD>0.15）时为 true，此时不得带 p25/p75 */
    estimated: z.ZodBoolean;
}, "strip", z.ZodTypeAny, {
    median: number;
    estimated: boolean;
    mean?: number | undefined;
    p25?: number | null | undefined;
    p75?: number | null | undefined;
}, {
    median: number;
    estimated: boolean;
    mean?: number | undefined;
    p25?: number | null | undefined;
    p75?: number | null | undefined;
}>, {
    median: number;
    estimated: boolean;
    mean?: number | undefined;
    p25?: number | null | undefined;
    p75?: number | null | undefined;
}, {
    median: number;
    estimated: boolean;
    mean?: number | undefined;
    p25?: number | null | undefined;
    p75?: number | null | undefined;
}>;
export declare const SkillSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    category: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    id: string;
    name: string;
    category?: string | undefined;
}, {
    id: string;
    name: string;
    category?: string | undefined;
}>;
export declare const RoleSkillSchema: z.ZodObject<{
    skillId: z.ZodString;
    importance: z.ZodEnum<["core", "plus"]>;
    /** 没有出处的技能不入库 */
    sources: z.ZodArray<z.ZodObject<{
        url: z.ZodString;
        note: z.ZodOptional<z.ZodString>;
        retrievedAt: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        url: string;
        retrievedAt: string;
        note?: string | undefined;
    }, {
        url: string;
        retrievedAt: string;
        note?: string | undefined;
    }>, "many">;
}, "strip", z.ZodTypeAny, {
    skillId: string;
    importance: "core" | "plus";
    sources: {
        url: string;
        retrievedAt: string;
        note?: string | undefined;
    }[];
}, {
    skillId: string;
    importance: "core" | "plus";
    sources: {
        url: string;
        retrievedAt: string;
        note?: string | undefined;
    }[];
}>;
export declare const RoleSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    industry: z.ZodString;
    summary: z.ZodOptional<z.ZodString>;
    anzsco: z.ZodArray<z.ZodString, "many">;
    skills: z.ZodArray<z.ZodObject<{
        skillId: z.ZodString;
        importance: z.ZodEnum<["core", "plus"]>;
        /** 没有出处的技能不入库 */
        sources: z.ZodArray<z.ZodObject<{
            url: z.ZodString;
            note: z.ZodOptional<z.ZodString>;
            retrievedAt: z.ZodString;
        }, "strip", z.ZodTypeAny, {
            url: string;
            retrievedAt: string;
            note?: string | undefined;
        }, {
            url: string;
            retrievedAt: string;
            note?: string | undefined;
        }>, "many">;
    }, "strip", z.ZodTypeAny, {
        skillId: string;
        importance: "core" | "plus";
        sources: {
            url: string;
            retrievedAt: string;
            note?: string | undefined;
        }[];
    }, {
        skillId: string;
        importance: "core" | "plus";
        sources: {
            url: string;
            retrievedAt: string;
            note?: string | undefined;
        }[];
    }>, "many">;
}, "strip", z.ZodTypeAny, {
    id: string;
    name: string;
    industry: string;
    anzsco: string[];
    skills: {
        skillId: string;
        importance: "core" | "plus";
        sources: {
            url: string;
            retrievedAt: string;
            note?: string | undefined;
        }[];
    }[];
    summary?: string | undefined;
}, {
    id: string;
    name: string;
    industry: string;
    anzsco: string[];
    skills: {
        skillId: string;
        importance: "core" | "plus";
        sources: {
            url: string;
            retrievedAt: string;
            note?: string | undefined;
        }[];
    }[];
    summary?: string | undefined;
}>;
export declare const SalaryStatSchema: z.ZodObject<{
    anzsco: z.ZodString;
    year: z.ZodString;
    salary: z.ZodEffects<z.ZodObject<{
        median: z.ZodNumber;
        mean: z.ZodOptional<z.ZodNumber>;
        p25: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
        p75: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
        /** 区间拟合不过关（TVD>0.15）时为 true，此时不得带 p25/p75 */
        estimated: z.ZodBoolean;
    }, "strip", z.ZodTypeAny, {
        median: number;
        estimated: boolean;
        mean?: number | undefined;
        p25?: number | null | undefined;
        p75?: number | null | undefined;
    }, {
        median: number;
        estimated: boolean;
        mean?: number | undefined;
        p25?: number | null | undefined;
        p75?: number | null | undefined;
    }>, {
        median: number;
        estimated: boolean;
        mean?: number | undefined;
        p25?: number | null | undefined;
        p75?: number | null | undefined;
    }, {
        median: number;
        estimated: boolean;
        mean?: number | undefined;
        p25?: number | null | undefined;
        p75?: number | null | undefined;
    }>;
}, "strip", z.ZodTypeAny, {
    anzsco: string;
    year: string;
    salary: {
        median: number;
        estimated: boolean;
        mean?: number | undefined;
        p25?: number | null | undefined;
        p75?: number | null | undefined;
    };
}, {
    anzsco: string;
    year: string;
    salary: {
        median: number;
        estimated: boolean;
        mean?: number | undefined;
        p25?: number | null | undefined;
        p75?: number | null | undefined;
    };
}>;
export type Source = z.infer<typeof SourceSchema>;
export type Salary = z.infer<typeof SalarySchema>;
export type Skill = z.infer<typeof SkillSchema>;
export type RoleSkill = z.infer<typeof RoleSkillSchema>;
export type Role = z.infer<typeof RoleSchema>;
export type SalaryStat = z.infer<typeof SalaryStatSchema>;
export declare const DatasetSchema: z.ZodObject<{
    meta: z.ZodObject<{
        dataVersion: z.ZodString;
        atoYear: z.ZodString;
        builtAt: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        dataVersion: string;
        atoYear: string;
        builtAt: string;
    }, {
        dataVersion: string;
        atoYear: string;
        builtAt: string;
    }>;
    skills: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        name: z.ZodString;
        category: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        id: string;
        name: string;
        category?: string | undefined;
    }, {
        id: string;
        name: string;
        category?: string | undefined;
    }>, "many">;
    roles: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        name: z.ZodString;
        industry: z.ZodString;
        summary: z.ZodOptional<z.ZodString>;
        anzsco: z.ZodArray<z.ZodString, "many">;
        skills: z.ZodArray<z.ZodObject<{
            skillId: z.ZodString;
            importance: z.ZodEnum<["core", "plus"]>;
            /** 没有出处的技能不入库 */
            sources: z.ZodArray<z.ZodObject<{
                url: z.ZodString;
                note: z.ZodOptional<z.ZodString>;
                retrievedAt: z.ZodString;
            }, "strip", z.ZodTypeAny, {
                url: string;
                retrievedAt: string;
                note?: string | undefined;
            }, {
                url: string;
                retrievedAt: string;
                note?: string | undefined;
            }>, "many">;
        }, "strip", z.ZodTypeAny, {
            skillId: string;
            importance: "core" | "plus";
            sources: {
                url: string;
                retrievedAt: string;
                note?: string | undefined;
            }[];
        }, {
            skillId: string;
            importance: "core" | "plus";
            sources: {
                url: string;
                retrievedAt: string;
                note?: string | undefined;
            }[];
        }>, "many">;
    }, "strip", z.ZodTypeAny, {
        id: string;
        name: string;
        industry: string;
        anzsco: string[];
        skills: {
            skillId: string;
            importance: "core" | "plus";
            sources: {
                url: string;
                retrievedAt: string;
                note?: string | undefined;
            }[];
        }[];
        summary?: string | undefined;
    }, {
        id: string;
        name: string;
        industry: string;
        anzsco: string[];
        skills: {
            skillId: string;
            importance: "core" | "plus";
            sources: {
                url: string;
                retrievedAt: string;
                note?: string | undefined;
            }[];
        }[];
        summary?: string | undefined;
    }>, "many">;
    salaries: z.ZodArray<z.ZodObject<{
        anzsco: z.ZodString;
        year: z.ZodString;
        salary: z.ZodEffects<z.ZodObject<{
            median: z.ZodNumber;
            mean: z.ZodOptional<z.ZodNumber>;
            p25: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
            p75: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
            /** 区间拟合不过关（TVD>0.15）时为 true，此时不得带 p25/p75 */
            estimated: z.ZodBoolean;
        }, "strip", z.ZodTypeAny, {
            median: number;
            estimated: boolean;
            mean?: number | undefined;
            p25?: number | null | undefined;
            p75?: number | null | undefined;
        }, {
            median: number;
            estimated: boolean;
            mean?: number | undefined;
            p25?: number | null | undefined;
            p75?: number | null | undefined;
        }>, {
            median: number;
            estimated: boolean;
            mean?: number | undefined;
            p25?: number | null | undefined;
            p75?: number | null | undefined;
        }, {
            median: number;
            estimated: boolean;
            mean?: number | undefined;
            p25?: number | null | undefined;
            p75?: number | null | undefined;
        }>;
    }, "strip", z.ZodTypeAny, {
        anzsco: string;
        year: string;
        salary: {
            median: number;
            estimated: boolean;
            mean?: number | undefined;
            p25?: number | null | undefined;
            p75?: number | null | undefined;
        };
    }, {
        anzsco: string;
        year: string;
        salary: {
            median: number;
            estimated: boolean;
            mean?: number | undefined;
            p25?: number | null | undefined;
            p75?: number | null | undefined;
        };
    }>, "many">;
}, "strip", z.ZodTypeAny, {
    skills: {
        id: string;
        name: string;
        category?: string | undefined;
    }[];
    meta: {
        dataVersion: string;
        atoYear: string;
        builtAt: string;
    };
    roles: {
        id: string;
        name: string;
        industry: string;
        anzsco: string[];
        skills: {
            skillId: string;
            importance: "core" | "plus";
            sources: {
                url: string;
                retrievedAt: string;
                note?: string | undefined;
            }[];
        }[];
        summary?: string | undefined;
    }[];
    salaries: {
        anzsco: string;
        year: string;
        salary: {
            median: number;
            estimated: boolean;
            mean?: number | undefined;
            p25?: number | null | undefined;
            p75?: number | null | undefined;
        };
    }[];
}, {
    skills: {
        id: string;
        name: string;
        category?: string | undefined;
    }[];
    meta: {
        dataVersion: string;
        atoYear: string;
        builtAt: string;
    };
    roles: {
        id: string;
        name: string;
        industry: string;
        anzsco: string[];
        skills: {
            skillId: string;
            importance: "core" | "plus";
            sources: {
                url: string;
                retrievedAt: string;
                note?: string | undefined;
            }[];
        }[];
        summary?: string | undefined;
    }[];
    salaries: {
        anzsco: string;
        year: string;
        salary: {
            median: number;
            estimated: boolean;
            mean?: number | undefined;
            p25?: number | null | undefined;
            p75?: number | null | undefined;
        };
    }[];
}>;
export type Dataset = z.infer<typeof DatasetSchema>;
export declare const GapRequestSchema: z.ZodObject<{
    fromRoleId: z.ZodString;
    toRoleId: z.ZodString;
    haveSkillIds: z.ZodArray<z.ZodString, "many">;
}, "strip", z.ZodTypeAny, {
    fromRoleId: string;
    toRoleId: string;
    haveSkillIds: string[];
}, {
    fromRoleId: string;
    toRoleId: string;
    haveSkillIds: string[];
}>;
export type GapRequest = z.infer<typeof GapRequestSchema>;
export declare const EventSchema: z.ZodObject<{
    sessionId: z.ZodString;
    type: z.ZodEnum<["started", "gap_viewed", "completed"]>;
}, "strip", z.ZodTypeAny, {
    type: "started" | "gap_viewed" | "completed";
    sessionId: string;
}, {
    type: "started" | "gap_viewed" | "completed";
    sessionId: string;
}>;
export declare const FeedbackSchema: z.ZodObject<{
    sessionId: z.ZodString;
    useful: z.ZodBoolean;
    comment: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    sessionId: string;
    useful: boolean;
    comment?: string | undefined;
}, {
    sessionId: string;
    useful: boolean;
    comment?: string | undefined;
}>;
