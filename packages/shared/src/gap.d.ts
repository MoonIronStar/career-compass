import type { Dataset, Salary } from './schema.js';
export type GapResult = {
    missing: Dataset['roles'][number]['skills'];
    matched: Dataset['roles'][number]['skills'];
    /** 目标岗位核心技能覆盖率；无核心技能时为 1 */
    coverage: number;
    salaryChange: {
        from: Salary | null;
        to: Salary | null;
        deltaMedian: number | null;
        estimated: boolean;
    };
};
export declare function roleSalary(ds: Dataset, roleId: string): Salary | null;
export declare function computeGap(ds: Dataset, fromRoleId: string, toRoleId: string, haveSkillIds: string[]): GapResult | null;
