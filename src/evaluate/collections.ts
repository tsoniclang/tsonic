import type { TypeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { ChargeSite } from "../model/limits.js";
import type { mut, uint32 } from "../platform/core.js";
import { Wide } from "../platform/wide.js";
import { numeric, type Types } from "../types/formation.js";
import { NumericBits } from "../types/numbers.js";
import { Aggregate, ConstantFin, ConstantNumber, type DefaultValue } from "../types/value.js";

export function createArray(types: Types, type: TypeId, implicit: boolean, site: ChargeSite,
    reports: mut<Reports>): Aggregate | null {
    const count = types.size(types.extent(type));
    if (count === null) throw new Error("Open array at execution");
    if (!reports.admitEvaluationBytes(site, 16)) return null;
    let fill: DefaultValue | null = null;
    if (implicit && count !== 0) {
        if (!reports.admitEvaluationBytes(site, 16)) return null;
        const kind = types.kind(types.argument(type, 0));
        const domain = numeric(kind);
        fill = domain !== null ? new ConstantNumber(domain, new NumericBits(Wide.of(0)))
            : kind === "Boolean" ? false : "Absence";
    }
    return new Aggregate(type, count, fill, null);
}

export function fromIndex(types: Types, result: TypeId, index: uint32, site: ChargeSite,
    reports: mut<Reports>): ConstantFin | "Absence" | null {
    const first = types.alternative(result, 0);
    const bounded = types.kind(first) === "Fin" ? first : types.alternative(result, 1);
    const count = types.size(types.extent(bounded));
    if (count === null) throw new Error("Open bound at execution");
    if (index >= count) return "Absence";
    if (!reports.admitEvaluationBytes(site, 16)) return null;
    return new ConstantFin(bounded, index);
}
