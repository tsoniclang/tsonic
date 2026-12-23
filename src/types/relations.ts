import type { Types } from "./formation.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { IdList } from "../base/id-list.js";
import { chargeRelation } from "../diagnostics/dimensions.js";
import { kindAbsence, kindBoolean, kindIndex, kindNever, kindNominal, kindPosition, kindShared, kindString, kindUnion,
    kindVariable, kindVoid, kindWeak, kindEntry, kindRegExp, kindUnknown } from "./domains.js";
import { type TransferCapability, copyable, implicitlyCopyable } from "../names/standard.js";
import { type TypeId, type TypeRow } from "./type-rows.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Span } from "../source/span.js";

export class CopyRequirement implements ImplicitlyCopyable {
    readonly grant: TransferCapability;

    constructor(grant: TransferCapability) {
        if (grant.moveOnly()) throw new Error("Expected copy capability");
        this.grant = grant;
    }
}

export const explicitCopy = new CopyRequirement(copyable);
export const implicitCopy = new CopyRequirement(implicitlyCopyable);

export function grantsTransfer(offered: TransferCapability | null, required: TransferCapability): boolean {
    return offered !== null && (required.moveOnly() || offered.implicit() || offered.same(required));
}

export function accepts(types: Types, expected: TypeId, actual: TypeId, reports: mut<Reports>, site: Span): boolean {
    if (expected.position === actual.position || types.kind(actual).same(kindNever)) return true;
    if (!types.kind(expected).same(kindUnion)) return false;
    const total = types.alternativeCount(expected);
    const union = types.kind(actual).same(kindUnion);
    const count: uint32 = union ? types.alternativeCount(actual) : 1;
    if (count >= total) return false;
    if (!reports.admitWork(chargeRelation, total, site) || !reports.admitWork(chargeRelation, count, site)) return false;
    let next: uint32 = 0;
    for (let index: uint32 = 0; index < count; index += 1) {
        const arm = union ? types.alternative(actual, index) : actual;
        while (next < total && types.alternative(expected, next).position < arm.position) next += 1;
        if (next === total || types.alternative(expected, next).position !== arm.position) return false;
        next += 1;
    }
    return true;
}

export function joinAbsence(types: mut<Types>, left: TypeId, right: TypeId,
    reports: mut<Reports>, site: Span): TypeId | null {
    if (reports.stopped()) return null;
    if (types.kind(left).same(kindVoid) || types.kind(right).same(kindVoid)) return null;
    if (!types.kind(left).same(kindAbsence) && !types.kind(right).same(kindAbsence)) return null;
    let pair = new IdList<TypeRow>();
    pair.append(left);
    pair.append(right);
    return types.union(pair, reports, site);
}

// For a type that is no union.
export function offersCopy(types: Types, type: TypeId, requirement: CopyRequirement): boolean {
    const kind = types.kind(type);
    if (kind.same(kindNominal) || kind.same(kindVariable)) {
        const variable = kind.same(kindVariable) ? types.variable(type) : null;
        const offered = variable === null ? types.nominalCapability(type) : types.bounds.transferBound(variable.declaration, variable.position);
        return grantsTransfer(offered, requirement.grant);
    }
    if (kind.same(kindShared) || kind.same(kindWeak)) return !requirement.grant.implicit();
    return kind.numeric() || kind.same(kindIndex) || kind.same(kindBoolean) || kind.same(kindString) || kind.same(kindPosition) || kind.same(kindEntry)
        || kind.same(kindRegExp) || kind.same(kindUnknown)
        || kind.same(kindAbsence) || kind.same(kindNever);
}

export function supportsCopy(types: Types, type: TypeId, requirement: CopyRequirement, reports: mut<Reports>, site: Span): boolean {
    if (!types.kind(type).same(kindUnion)) return offersCopy(types, type, requirement);
    const count = types.alternativeCount(type);
    if (!reports.admitWork(chargeRelation, count, site)) return false;
    for (let index: uint32 = 0; index < count; index += 1) {
        if (!offersCopy(types, types.alternative(type, index), requirement)) return false;
    }
    return true;
}
