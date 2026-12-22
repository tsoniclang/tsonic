import { kindBoolean, kindFin, numeric } from "../types/domains.js";
import { type TypeId } from "../types/type-rows.js";
import type { Reports } from "../diagnostics/reports.js";
import type { EvaluationSite } from "../diagnostics/trail.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import { type Types } from "../types/formation.js";
import { Aggregate, Scalar, boundedValue, constantValue, scalarConstant,
    type ConstantValue, type RuntimeValue, zeroBits } from "../types/value.js";

export function createArray(types: Types, type: TypeId, implicit: boolean, site: EvaluationSite,
    reports: mut<Reports>): Aggregate | null {
    const count = types.size(types.extent(type));
    if (count === null) throw new Error("Open array at execution");
    if (!reports.admitEvaluationBytes(site, 16)) return null;
    let fill: ConstantValue | null = null;
    if (implicit && count !== 0) {
        if (!reports.admitEvaluationBytes(site, 16)) return null;
        const kind = types.kind(types.argument(type, 0));
        const domain = numeric(kind);
        fill = domain !== null ? scalarConstant(Scalar.number(domain, zeroBits))
            : constantValue(kind.same(kindBoolean) ? types.literals.logical(false) : types.literals.absence);
    }
    return new Aggregate(type, count, fill, null, null);
}

export function fromIndex(types: Types, result: TypeId, index: uint32, site: EvaluationSite,
    reports: mut<Reports>): RuntimeValue | null {
    const first = types.alternative(result, 0);
    const bounded = types.kind(first).same(kindFin) ? first : types.alternative(result, 1);
    const count = types.size(types.extent(bounded));
    if (count === null) throw new Error("Open bound at execution");
    if (index >= count) return types.literals.absence;
    if (!reports.admitEvaluationBytes(site, 16)) return null;
    return boundedValue(bounded, index);
}
