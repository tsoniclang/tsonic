import { subjectOf, subjectScope, subjectType, type Subject } from "../formation/bounds.js";
import { rowAt, rowCount } from "../../platform/list.js";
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
    kindRefined,
    kindBaseProjection,
    kindUnion,
    kindVoid,
} from "../domains/domains.js";
import {
    PlainCapability,
    plainStorage,
    TransferCapability,
    ThreadCapability,
    copyable,
    implicitlyCopyable,
} from "../../names/declarations/standard.js";
import {
    conditionTerms,
    Capability,
    BaseSet,
    Either,
    Equal,
    Together,
    type TypeId,
    type TypeRow,
} from "../rows/type-rows.js";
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

// Equal qualifiers of two function types, equal access of their inputs and equal origins of their results.
// The types at these places may differ.
export function sameConvention(types: Types, first: TypeId, other: TypeId): boolean {
    const left = types.at(first).contract;
    const right = types.at(other).contract;
    if (left === null ? right !== null : right === null || left.key() !== right.key()) {
        return false;
    }
    const count = types.parameterCount(first);
    if (!types.resultBindingId(first).same(types.resultBindingId(other)) || count !== types.parameterCount(other)) {
        return false;
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        if (!types.parameterAccess(first, i).same(types.parameterAccess(other, i))) {
            return false;
        }
    }
    return true;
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

type StorageRight = CopyRequirement | PlainCapability;

function direct(types: Types, type: TypeId, right: StorageRight): boolean {
    const kind = types.kind(type);
    if (kind.same(kindNominal)) {
        return is<CopyRequirement>(right)
            ? grantsTransfer(types.nominalCapability(type), right.grant)
            : types.bounds.plainClass(types.nominalOwner(type));
    }
    if (kind.same(kindBaseProjection) || kind.same(kindRefined)) {
        return is<CopyRequirement>(right);
    }
    if (kind.numeric()) {
        return true;
    }
    return (
        is<CopyRequirement>(right) &&
        (kind.same(kindBoolean) ||
            kind.same(kindChar) ||
            kind.same(kindString) ||
            kind.same(kindAbsence) ||
            kind.same(kindNever))
    );
}

function carries(
    types: Types,
    predicate: TypeId,
    right: CopyRequirement | PlainCapability | ThreadCapability,
): boolean {
    const shape = types.at(predicate).shape;
    if (is<BaseSet>(shape)) {
        return !is<PlainCapability>(right);
    }
    if (is<Capability>(shape)) {
        const meaning = shape.declaration.meaning;
        if (is<ThreadCapability>(right)) {
            return is<ThreadCapability>(meaning) && meaning.send === right.send;
        }
        if (is<PlainCapability>(right)) {
            return is<PlainCapability>(meaning);
        }
        return is<TransferCapability>(meaning) && grantsTransfer(meaning, right.grant);
    }
    if (is<Equal>(shape)) {
        return !is<ThreadCapability>(right) && direct(types, shape.expected, right);
    }
    if (!is<Together | Either>(shape)) {
        return false;
    }
    const every = is<Either>(shape);
    const terms = conditionTerms(shape);
    for (let i: uint32 = 0; i < terms.count; i += 1) {
        if (carries(types, types.argument(terms, i), right) !== every) {
            return !every;
        }
    }
    return every && terms.count !== 0;
}

function offers(types: Types, subject: Subject, right: StorageRight): boolean {
    const type = subjectType(subject);
    if (direct(types, type, right)) {
        return true;
    }
    if (!types.kind(type).open() && subjectScope(subject) === null) {
        return false;
    }
    return assumes(types, subject, right);
}

// Project a guaranteed capability from lexical facts, including the elementary storage
// grants. Structural thread derivation, trusted classes and method obligations stay in
// signatures/types/threads.
export function assumes(
    types: Types,
    subject: Subject,
    right: CopyRequirement | PlainCapability | ThreadCapability,
): boolean {
    const facts = types.bounds.conditions(subject);
    for (let i: uint32 = 0; i < rowCount(facts); i += 1) {
        if (carries(types, rowAt(facts, i).predicate, right)) {
            return true;
        }
    }
    return false;
}

export function offersCopy(types: Types, subject: Subject, requirement: CopyRequirement): boolean {
    return offers(types, subject, requirement);
}

export function supportsPlain(types: Types, subject: Subject, reports: mut<Reports>, site: Span): boolean {
    const kind = types.kind(subjectType(subject));
    if (!kind.same(kindArray) && !kind.same(kindRecord)) {
        return offers(types, subject, plainStorage);
    }
    return components(types, subject, plainStorage, reports, site);
}

export function supportsCopy(
    types: Types,
    subject: Subject,
    requirement: CopyRequirement,
    reports: mut<Reports>,
    site: Span,
): boolean {
    const root = types.kind(subjectType(subject));
    if (!root.same(kindUnion) && !root.same(kindRecord)) {
        return offersCopy(types, subject, requirement);
    }
    return components(types, subject, requirement, reports, site);
}

// A fixed array contributes the element type once. Its length is a static argument.
function components(
    types: Types,
    subject: Subject,
    requirement: StorageRight,
    reports: mut<Reports>,
    site: Span,
): boolean {
    let seen = new PairIndex();
    let pending = new IdList<TypeRow>();
    const scope = subjectScope(subject);
    pending.append(subjectType(subject));
    while (pending.count() !== 0) {
        const part = pending.pop();
        const kind = types.kind(part);
        const union = is<CopyRequirement>(requirement) && kind.same(kindUnion);
        const array = is<PlainCapability>(requirement) && kind.same(kindArray);
        if (!union && !array && !kind.same(kindRecord)) {
            if (!offers(types, subjectOf(scope, part), requirement)) {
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
