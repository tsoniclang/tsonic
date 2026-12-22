import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import type { BodyRows } from "../core/body.js";
import { Test } from "../core/compute.js";
import type { OperationRow } from "../core/operation.js";
import type { Reports } from "../diagnostics/reports.js";
import { is, type mut, type uint32 } from "../platform/core.js";
import type { Span } from "../source/span.js";
import type { Types } from "../types/formation.js";
import { partition } from "../types/patterns.js";
import type { TypeRow } from "../types/type-rows.js";
import type { Relocation } from "./relocate.js";

// The open partition says what could match. Only the applied pattern decides what does match.
export function checks(types: mut<Types>, rows: BodyRows, map: mut<Relocation>, site: Span,
    reports: mut<Reports>): boolean {
    for (let i: uint32 = 0; i < rows.operations.count(); i += 1) {
        const op = rows.operations.at(new Id<OperationRow>(i)).operation;
        if (!is<Test>(op)) continue;
        const source = map.type(rows.places.at(op.place).type);
        let arms = new IdList<TypeRow>();
        for (let j: uint32 = 0; j < op.arms.count; j += 1) arms.append(map.type(rows.pool.at(op.arms, j)));
        const pattern = arms.count() === 1 ? arms.at(0) : types.union(arms, reports, site);
        if (pattern === null) return false;
        const split = partition(types, source, pattern, reports, site);
        if (split === null) return false;
        map.matches.insert(op.result.position, 0, split.matched.position);
    }
    return true;
}
