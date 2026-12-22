import type { TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { Span } from "../model/span.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowCount } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import { libraryKind, Partition, TypeList, type Types } from "./formation.js";

function arm(types: Types, root: TypeId, index: uint32): TypeId {
    return types.kind(root) === "Union" ? types.alternative(root, index) : root;
}

function width(types: Types, root: TypeId): uint32 {
    return types.kind(root) === "Union" ? types.alternativeCount(root) : 1;
}

function concreteHead(types: Types, type: TypeId): boolean {
    const kind = types.kind(type);
    return kind === "Nominal" || kind === "Interface" || libraryKind(kind) !== null;
}

function validate(types: Types, partials: TypeList, reports: mut<Reports>, site: Span): boolean {
    let seen = new PairIndex();
    let stack = new TypeList();
    for (let slot: uint32 = 0; slot < partials.count(); slot += 1) stack.append(partials.at(slot));
    while (stack.count() > 0) {
        const pattern = stack.pop();
        if (seen.insert(pattern.index(), 0, 0) !== null) continue;
        if (!concreteHead(types, pattern)) {
            reports.report(Finding.simple("SIG10", site));
            return false;
        }
        const count = types.argumentCount(pattern);
        if (!reports.admitWork("relation", count, site)) return false;
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const input = types.argument(pattern, slot);
            if (types.patterned(input) && types.kind(input) !== "Wildcard") stack.append(input);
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

    possible(): boolean { return this.answer === null || this.answer; }
    certain(): boolean { return this.answer !== null && this.answer; }
}

const matches = new Match(true);
const differs = new Match(false);
const unresolved = new Match(null);

export function matchPattern(types: Types, subject: TypeId, pattern: TypeId, reports: mut<Reports>, site: Span): Match | null {
    if (!reports.admitWork("relation", 1, site)) return null;
    let stack = createList<Pair>();
    let seen = new PairIndex();
    appendRow(stack, new Pair(subject, pattern));
    let result = matches;
    while (rowCount(stack) !== 0) {
        const pair = popRow(stack);
        const source = pair.subject;
        const target = pair.pattern;
        if (source.index() === target.index() || types.kind(target) === "Wildcard" || types.kind(source) === "Wildcard") continue;
        if (!types.patterned(target) && !types.patterned(source)) {
            if (!types.open(source) && !types.open(target)) return differs;
            result = unresolved;
            continue;
        }
        if (!concreteHead(types, source) || !concreteHead(types, target)) {
            if (concreteHead(types, source) || concreteHead(types, target)) {
                const other = concreteHead(types, source) ? target : source;
                if (!types.open(other)) return differs;
            }
            result = unresolved;
            continue;
        }
        if (types.kind(source) !== types.kind(target)) return differs;
        if ((types.kind(source) === "Nominal" || types.kind(source) === "Interface") && types.nominalOwner(source).index() !== types.nominalOwner(target).index()) return differs;
        if (seen.insert(source.index(), target.index(), 0) !== null) continue;
        const count = types.argumentCount(target);
        if (!reports.admitWork("relation", count, site)) return null;
        for (let slot = count; slot > 0; slot -= 1) {
            appendRow(stack, new Pair(types.argument(source, slot - 1), types.argument(target, slot - 1)));
        }
    }
    return result;
}

function absence(types: mut<Types>, source: TypeId, empty: TypeId, reports: mut<Reports>, site: Span): Partition | null {
    const count = width(types, source);
    if (count > 1 && !reports.admitWork("relation", count, site)) return null;
    let kept = new TypeList();
    let possible = false;
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const type = arm(types, source, slot);
        const kind = types.kind(type);
        if (kind === "Absence" || kind === "Variable" || kind === "Application") possible = true;
        if (kind !== "Absence") kept.append(type);
    }
    return new Partition(possible ? types.primitive("Absence") : empty, kept.count() === count ? source : types.sortedUnion(kept));
}

export function partitionAbsence(types: mut<Types>, source: TypeId, reports: mut<Reports>, site: Span): Partition | null {
    const absence = types.primitive("Absence");
    return partition(types, source, absence, reports, site);
}

export function partition(types: mut<Types>, source: TypeId, pattern: TypeId, reports: mut<Reports>, site: Span): Partition | null {
    const empty = types.primitive("Never");
    if (types.patterned(source)) throw new Error("A pattern cannot be a value");
    if (source.index() === pattern.index()) return new Partition(source, empty);
    if (types.kind(pattern) === "Never") return new Partition(empty, source);
    if (types.kind(pattern) === "Absence") return absence(types, source, empty, reports, site);
    const inputs = width(types, source);
    const count = width(types, pattern);
    if (!reports.admitWork("relation", inputs, site) || !reports.admitWork("relation", count, site)) return null;
    let partials = types.patterned(pattern) ? new TypeList() : null;
    let openPattern = types.open(pattern);
    if (partials !== null) {
        openPattern = false;
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const target = arm(types, pattern, slot);
            if (types.patterned(target)) partials.append(target);
            else if (types.open(target)) openPattern = true;
        }
        if (!validate(types, partials, reports, site)) return null;
    }
    if (types.kind(source) === "Never") return new Partition(empty, source);
    let matched = new TypeList();
    let remaining = new TypeList();
    let next: uint32 = 0;
    let exact: uint32 = 0;
    let openInput = false;
    for (let slot: uint32 = 0; slot < inputs; slot += 1) {
        const input = arm(types, source, slot);
        while (next < count && arm(types, pattern, next).index() < input.index()) next += 1;
        if (next < count && arm(types, pattern, next).index() === input.index()) {
            matched.append(input);
            exact += 1;
            continue;
        }
        let outcome = types.open(input) || openPattern ? unresolved : differs;
        if (partials !== null) {
            for (let index: uint32 = 0; index < partials.count(); index += 1) {
                const result = matchPattern(types, input, partials.at(index), reports, site);
                if (result === null) return null;
                if (result.possible()) outcome = result;
                if (result.certain()) break;
            }
        }
        if (!outcome.certain()) remaining.append(input);
        if (outcome.possible()) matched.append(input);
        if (types.open(input)) openInput = true;
    }
    const covered = partials === null && (exact === count || (openInput && !openPattern));
    return new Partition(covered ? pattern : types.sortedUnion(matched), types.sortedUnion(remaining));
}
