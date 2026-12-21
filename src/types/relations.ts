import { grantsTransfer } from "../model/core.js";
import type { TypeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { Span } from "../model/span.js";
import type { mut, uint32 } from "../platform/core.js";
import { numeric, TypeList, type Types } from "./formation.js";

export function accepts(types: Types, expected: TypeId, actual: TypeId, reports: mut<Reports>, site: Span): boolean {
    if (expected.index() === actual.index() || types.kind(actual) === "Never") return true;
    if (types.kind(expected) !== "Union") return false;
    const total = types.alternativeCount(expected);
    const union = types.kind(actual) === "Union";
    const count = union ? types.alternativeCount(actual) : 1;
    if (count >= total) return false;
    if (!reports.admitWork("relation", total, site) || !reports.admitWork("relation", count, site)) return false;
    let next: uint32 = 0;
    for (let index: uint32 = 0; index < count; index += 1) {
        const arm = union ? types.alternative(actual, index) : actual;
        while (next < total && types.alternative(expected, next).index() < arm.index()) next += 1;
        if (next === total || types.alternative(expected, next).index() !== arm.index()) return false;
        next += 1;
    }
    return true;
}

export function join(types: mut<Types>, left: TypeId, right: TypeId, expected: TypeId | null,
    reports: mut<Reports>, site: Span): TypeId | null {
    if (accepts(types, left, right, reports, site)) return left;
    if (reports.stopped()) return null;
    if (accepts(types, right, left, reports, site)) return right;
    if (reports.stopped()) return null;
    if (expected !== null && types.kind(expected) === "Union" && accepts(types, expected, left, reports, site)
        && accepts(types, expected, right, reports, site)) return expected;
    if (reports.stopped() || types.kind(left) === "Void" || types.kind(right) === "Void") return null;
    if (types.kind(left) !== "Absence" && types.kind(right) !== "Absence") return null;
    const pair = new TypeList();
    pair.append(left);
    pair.append(right);
    return types.union(pair, reports, site);
}

type CopyRequirement = "ImplicitlyCopyable" | "Copyable";

function copyArm(types: Types, type: TypeId, requirement: CopyRequirement): boolean {
    const kind = types.kind(type);
    if (kind === "Nominal" || kind === "Variable") {
        const variable = kind === "Variable" ? types.variable(type) : null;
        const offered = variable === null ? types.nominalCapability(type) : types.transferBound(variable.declaration, variable.position);
        return grantsTransfer(offered, requirement);
    }
    if (kind === "Shared" || kind === "Weak") return requirement === "Copyable";
    return numeric(kind) !== null || kind === "Fin" || kind === "Boolean" || kind === "String" || kind === "Absence" || kind === "Never";
}

export function supportsCopy(types: Types, type: TypeId, requirement: CopyRequirement, reports: mut<Reports>, site: Span): boolean {
    if (types.kind(type) !== "Union") return copyArm(types, type, requirement);
    const count = types.alternativeCount(type);
    if (!reports.admitWork("relation", count, site)) return false;
    for (let index: uint32 = 0; index < count; index += 1) {
        if (!copyArm(types, types.alternative(type, index), requirement)) return false;
    }
    return true;
}
