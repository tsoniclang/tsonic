import { type TypeId, type TypeRow, Partition, type TypeList } from "../rows/type-rows.js";
import { IdList } from "../../base/identity/list.js";
import { chargeRelation } from "../../diagnostics/dimensions.js";
import { issueSIG10 } from "../../diagnostics/codes.js";
import { kindAbsence, kindInterface, kindNever, kindNominal, kindRecord, kindWildcard } from "../domains/domains.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, popRow, rowCount } from "../../platform/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Types } from "../formation/formation.js";

// Whether every member of the second type is one of the first. Both have their members in the order of the rows.
export function includes(types: Types, whole: TypeId, part: TypeId): boolean {
    const count = types.memberCount(whole);
    let next: uint32 = 0;
    for (let slot: uint32 = 0; slot < types.memberCount(part); slot += 1) {
        const member = types.member(part, slot);
        while (next < count && types.member(whole, next).position < member.position) {
            next += 1;
        }
        if (next === count || !types.member(whole, next).same(member)) {
            return false;
        }
    }
    return true;
}

function concreteHead(types: Types, type: TypeId): boolean {
    const kind = types.kind(type);
    return kind.same(kindNominal) || kind.same(kindInterface) || kind.same(kindRecord) || kind.library();
}

function validate(types: Types, partials: TypeList, reports: mut<Reports>, site: Span): boolean {
    let seen = new PairIndex();
    let stack = new IdList<TypeRow>();
    for (let slot: uint32 = 0; slot < partials.count(); slot += 1) {
        stack.append(partials.at(slot));
    }
    while (stack.count() > 0) {
        const pattern = stack.pop();
        if (seen.insert(pattern.position, 0, 0) !== null) {
            continue;
        }
        if (!concreteHead(types, pattern)) {
            reports.report(Finding.plain(issueSIG10, site, null));
            return false;
        }
        const count = types.argumentCount(pattern);
        if (!reports.admitWork(chargeRelation, count, site)) {
            return false;
        }
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const input = types.argument(pattern, slot);
            if (types.patterned(input) && !types.kind(input).same(kindWildcard)) {
                stack.append(input);
            }
        }
    }
    return true;
}

class Pair implements ImplicitlyCopyable {
    readonly subject: TypeId;
    readonly pattern: TypeId;

    constructor(subject: TypeId, pattern: TypeId) {
        this.subject = subject;
        this.pattern = pattern;
    }
}

class Match implements ImplicitlyCopyable {
    private readonly answer: boolean | null;

    constructor(answer: boolean | null) {
        this.answer = answer;
    }

    possible(): boolean {
        return this.answer === null || this.answer;
    }
    certain(): boolean {
        return this.answer !== null && this.answer;
    }
}

const matches = new Match(true);
const differs = new Match(false);
const unresolved = new Match(null);

export function matchPattern(
    types: Types,
    subject: TypeId,
    pattern: TypeId,
    reports: mut<Reports>,
    site: Span,
): Match | null {
    if (!reports.admitWork(chargeRelation, 1, site)) {
        return null;
    }
    let stack = createList<Pair>();
    let seen = new PairIndex();
    appendRow(stack, new Pair(subject, pattern));
    let result = matches;
    while (rowCount(stack) !== 0) {
        const pair = popRow(stack);
        const source = pair.subject;
        const target = pair.pattern;
        if (
            source.position === target.position ||
            types.kind(target).same(kindWildcard) ||
            types.kind(source).same(kindWildcard)
        ) {
            continue;
        }
        if (!types.patterned(target) && !types.patterned(source)) {
            if (!types.open(source) && !types.open(target)) {
                return differs;
            }
            result = unresolved;
            continue;
        }
        if (!concreteHead(types, source) || !concreteHead(types, target)) {
            if (concreteHead(types, source) || concreteHead(types, target)) {
                const other = concreteHead(types, source) ? target : source;
                if (!types.open(other)) {
                    return differs;
                }
            }
            result = unresolved;
            continue;
        }
        if (!types.kind(source).same(types.kind(target))) {
            return differs;
        }
        if (
            (types.kind(source).same(kindNominal) || types.kind(source).same(kindInterface)) &&
            types.nominalOwner(source).position !== types.nominalOwner(target).position
        ) {
            return differs;
        }
        if (types.kind(source).same(kindRecord) && types.recordNames(source).set !== types.recordNames(target).set) {
            return differs;
        }
        if (seen.insert(source.position, target.position, 0) !== null) {
            continue;
        }
        const count = types.argumentCount(target);
        if (!reports.admitWork(chargeRelation, count, site)) {
            return null;
        }
        for (let slot = count; slot > 0; slot -= 1) {
            appendRow(stack, new Pair(types.argument(source, slot - 1), types.argument(target, slot - 1)));
        }
    }
    return result;
}

function absence(
    types: mut<Types>,
    source: TypeId,
    empty: TypeId,
    reports: mut<Reports>,
    site: Span,
): Partition | null {
    const count = types.memberCount(source);
    if (count > 1 && !reports.admitWork(chargeRelation, count, site)) {
        return null;
    }
    let kept = new IdList<TypeRow>();
    let possible = false;
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const type = types.member(source, slot);
        const kind = types.kind(type);
        if (kind.same(kindAbsence) || types.arbitrary(type)) {
            possible = true;
        }
        if (!kind.same(kindAbsence)) {
            kept.append(type);
        }
    }
    return new Partition(
        possible ? types.primitive(kindAbsence) : empty,
        kept.count() === count ? source : types.sortedUnion(kept),
    );
}

export function partitionAbsence(
    types: mut<Types>,
    source: TypeId,
    reports: mut<Reports>,
    site: Span,
): Partition | null {
    const absence = types.primitive(kindAbsence);
    return partition(types, source, absence, reports, site);
}

export function partition(
    types: mut<Types>,
    source: TypeId,
    pattern: TypeId,
    reports: mut<Reports>,
    site: Span,
): Partition | null {
    const empty = types.primitive(kindNever);
    if (types.patterned(source)) {
        throw new Error("A pattern cannot be a value");
    }
    if (source.position === pattern.position) {
        return new Partition(source, empty);
    }
    if (types.kind(pattern).same(kindNever)) {
        return new Partition(empty, source);
    }
    if (types.kind(pattern).same(kindAbsence)) {
        return absence(types, source, empty, reports, site);
    }
    const inputs = types.memberCount(source);
    const count = types.memberCount(pattern);
    if (!reports.admitWork(chargeRelation, inputs, site) || !reports.admitWork(chargeRelation, count, site)) {
        return null;
    }
    let partials = types.patterned(pattern) ? new IdList<TypeRow>() : null;
    let openPattern = types.open(pattern);
    if (partials !== null) {
        openPattern = false;
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const target = types.member(pattern, slot);
            if (types.patterned(target)) {
                partials.append(target);
            } else if (types.open(target)) {
                openPattern = true;
            }
        }
        if (!validate(types, partials, reports, site)) {
            return null;
        }
    }
    if (types.kind(source).same(kindNever)) {
        return new Partition(empty, source);
    }
    let matched = new IdList<TypeRow>();
    let remaining = new IdList<TypeRow>();
    let next: uint32 = 0;
    let exact: uint32 = 0;
    let openInput = false;
    for (let slot: uint32 = 0; slot < inputs; slot += 1) {
        const input = types.member(source, slot);
        while (next < count && types.member(pattern, next).position < input.position) {
            next += 1;
        }
        if (next < count && types.member(pattern, next).position === input.position) {
            matched.append(input);
            exact += 1;
            continue;
        }
        let outcome = types.open(input) || openPattern ? unresolved : differs;
        if (partials !== null) {
            for (let index: uint32 = 0; index < partials.count(); index += 1) {
                const result = matchPattern(types, input, partials.at(index), reports, site);
                if (result === null) {
                    return null;
                }
                if (result.possible()) {
                    outcome = result;
                }
                if (result.certain()) {
                    break;
                }
            }
        }
        if (!outcome.certain()) {
            remaining.append(input);
        }
        if (outcome.possible()) {
            matched.append(input);
        }
        if (types.open(input)) {
            openInput = true;
        }
    }
    const covered = partials === null && (exact === count || (openInput && !openPattern));
    return new Partition(covered ? pattern : types.sortedUnion(matched), types.sortedUnion(remaining));
}
