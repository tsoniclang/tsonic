import type { Types } from "../formation/formation.js";
import { is, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { chargeRelation } from "../../diagnostics/dimensions.js";
import {
    kindChar,
    kindArray,
    kindAbsence,
    kindBoolean,
    kindNever,
    kindNominal,
    kindRecord,
    kindString,
    kindUnion,
    kindVariable,
    kindVoid,
} from "../domains/domains.js";
import {
    PlainCapability,
    plainStorage,
    type TransferCapability,
    copyable,
    implicitlyCopyable,
} from "../../names/declarations/standard.js";
import { type TypeId, type TypeRow } from "../rows/type-rows.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";

export class CopyRequirement implements ImplicitlyCopyable {
    readonly grant: TransferCapability;

    constructor(grant: TransferCapability) {
        this.grant = grant;
    }
}

export const explicitCopy = new CopyRequirement(copyable);
export const implicitCopy = new CopyRequirement(implicitlyCopyable);

export function grantsTransfer(offered: TransferCapability | null, required: TransferCapability): boolean {
    return offered !== null && (offered.implicit() || offered.same(required));
}

// A checked loss of guarantees changes the allowed uses, preserving the original supplier.
export function contractConversion(types: Types, expected: TypeId, actual: TypeId): boolean {
    if (expected.same(actual) || !types.baseType(expected).same(types.baseType(actual))) {
        return false;
    }
    const wanted = types.at(expected).contract;
    const given = types.at(actual).contract;
    if (given !== null && given.once && (wanted === null || !wanted.once)) {
        return false;
    }
    return (
        wanted === null ||
        ((!wanted.sends || (given !== null && given.sends)) && (!wanted.shares || (given !== null && given.shares)))
    );
}

export function accepts(types: Types, expected: TypeId, actual: TypeId, reports: mut<Reports>, site: Span): boolean {
    if (expected.position === actual.position || types.kind(actual).same(kindNever)) {
        return true;
    }
    if (contractConversion(types, expected, actual)) {
        return true;
    }
    if (!types.kind(expected).same(kindUnion)) {
        return false;
    }
    const total = types.alternativeCount(expected);
    const union = types.kind(actual).same(kindUnion);
    const count: uint32 = union ? types.alternativeCount(actual) : 1;
    if (count >= total) {
        return false;
    }
    if (!reports.admitWork(chargeRelation, total, site) || !reports.admitWork(chargeRelation, count, site)) {
        return false;
    }
    let next: uint32 = 0;
    for (let index: uint32 = 0; index < count; index += 1) {
        const arm = union ? types.alternative(actual, index) : actual;
        while (next < total && types.alternative(expected, next).position < arm.position) {
            next += 1;
        }
        if (next === total || types.alternative(expected, next).position !== arm.position) {
            return false;
        }
        next += 1;
    }
    return true;
}

export function joinAbsence(
    types: mut<Types>,
    left: TypeId,
    right: TypeId,
    reports: mut<Reports>,
    site: Span,
): TypeId | null {
    if (reports.stopped()) {
        return null;
    }
    if (types.kind(left).same(kindVoid) || types.kind(right).same(kindVoid)) {
        return null;
    }
    if (!types.kind(left).same(kindAbsence) && !types.kind(right).same(kindAbsence)) {
        return null;
    }
    let pair = new IdList<TypeRow>();
    pair.append(left);
    pair.append(right);
    return types.union(pair, reports, site);
}

// For a type that is no union and no record. `supportsCopy` looks into these.
export function offersCopy(types: Types, type: TypeId, requirement: CopyRequirement): boolean {
    const kind = types.kind(type);
    if (kind.same(kindNominal) || kind.same(kindVariable)) {
        const variable = kind.same(kindVariable) ? types.variable(type) : null;
        const offered =
            variable === null
                ? types.nominalCapability(type)
                : types.bounds.transferBound(variable.declaration, variable.position);
        return grantsTransfer(offered, requirement.grant);
    }
    return (
        kind.numeric() ||
        kind.same(kindBoolean) ||
        kind.same(kindChar) ||
        kind.same(kindString) ||
        kind.same(kindAbsence) ||
        kind.same(kindNever)
    );
}

function offersPlain(types: Types, type: TypeId): boolean {
    const kind = types.kind(type);
    if (kind.same(kindNominal)) {
        return types.bounds.plainBound(types.nominalOwner(type), null);
    }
    if (!kind.same(kindVariable)) {
        return kind.numeric();
    }
    const variable = types.variable(type);
    return types.bounds.plainBound(variable.declaration, variable.position);
}

export function supportsPlain(types: Types, type: TypeId, reports: mut<Reports>, site: Span): boolean {
    const kind = types.kind(type);
    if (!kind.same(kindArray) && !kind.same(kindRecord)) {
        return offersPlain(types, type);
    }
    return components(types, type, plainStorage, reports, site);
}

export function supportsCopy(
    types: Types,
    type: TypeId,
    requirement: CopyRequirement,
    reports: mut<Reports>,
    site: Span,
): boolean {
    const root = types.kind(type);
    if (!root.same(kindUnion) && !root.same(kindRecord)) {
        return offersCopy(types, type, requirement);
    }
    return components(types, type, requirement, reports, site);
}

// A fixed array contributes the element type once. Its length is a static argument.
function components(
    types: Types,
    type: TypeId,
    requirement: CopyRequirement | PlainCapability,
    reports: mut<Reports>,
    site: Span,
): boolean {
    let seen = new PairIndex();
    let pending = new IdList<TypeRow>();
    pending.append(type);
    while (pending.count() !== 0) {
        const part = pending.pop();
        const kind = types.kind(part);
        const union = is<CopyRequirement>(requirement) && kind.same(kindUnion);
        const array = is<PlainCapability>(requirement) && kind.same(kindArray);
        if (!union && !array && !kind.same(kindRecord)) {
            if (is<CopyRequirement>(requirement) ? !offersCopy(types, part, requirement) : !offersPlain(types, part)) {
                return false;
            }
            continue;
        }
        // Many fields can have the same record as their type.
        if (seen.insert(part.position, 0, 0) !== null) {
            continue;
        }
        const count: uint32 = array ? 1 : union ? types.alternativeCount(part) : types.argumentCount(part);
        if (!reports.admitWork(chargeRelation, count, site)) {
            return false;
        }
        for (let end = count; end > 0; end -= 1) {
            if (kind.same(kindRecord)) {
                const access = types.fieldAccess(part, end - 1);
                if (access.mutable() || (!access.owned() && is<PlainCapability>(requirement))) {
                    return false;
                }
                if (!access.owned()) {
                    continue;
                }
            }
            const next = union ? types.alternative(part, end - 1) : types.argument(part, end - 1);
            pending.append(next);
        }
    }
    return true;
}
