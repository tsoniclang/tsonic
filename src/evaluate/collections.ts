import type { TypeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { EvaluationSite } from "../model/limits.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import { numeric, type Types } from "../types/formation.js";
import { NumericBits } from "../platform/bits.js";
import { Aggregate, ConstantFin, ConstantNumber, type DefaultValue } from "../types/value.js";

export function createArray(types: Types, type: TypeId, implicit: boolean, site: EvaluationSite,
    reports: mut<Reports>): Aggregate | null {
    const count = types.size(types.extent(type));
    if (count === null) throw new Error("Open array at execution");
    if (!reports.admitEvaluationBytes(site, 16)) return null;
    let fill: DefaultValue | null = null;
    if (implicit && count !== 0) {
        if (!reports.admitEvaluationBytes(site, 16)) return null;
        const kind = types.kind(types.argument(type, 0));
        const domain = numeric(kind);
        fill = domain !== null ? new ConstantNumber(domain, new NumericBits(0, 0))
            : kind === "Boolean" ? false : "Absence";
    }
    return new Aggregate(type, count, fill, null, null);
}

export function fromIndex(types: Types, result: TypeId, index: uint32, site: EvaluationSite,
    reports: mut<Reports>): ConstantFin | "Absence" | null {
    const first = types.alternative(result, 0);
    const bounded = types.kind(first) === "Fin" ? first : types.alternative(result, 1);
    const count = types.size(types.extent(bounded));
    if (count === null) throw new Error("Open bound at execution");
    if (index >= count) return "Absence";
    if (!reports.admitEvaluationBytes(site, 16)) return null;
    return new ConstantFin(bounded, index);
}
