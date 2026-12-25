// The contract of an external operation: what is stated about its declaration, and the careful value for everything else.
import { issueEXTERNAL01, issueEXTERNAL02 } from "../../diagnostics/codes.js";
import { chargeHeaders } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Error, type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowCount } from "../../platform/list.js";
import { CallRule, ExternalRules, InputRules, OperationRule, ParameterRule, Passing, PlaceRule } from "../../source/external.js";
import { AboveMinimum, Accepts, AllowedNumber, AllowedText, AllowedTruth, type AllowedValue, AnyThread, calledDuring, calledForeign,
    calledLater, calledOverlapping, CallTime, Ends, Escapes, Fails, InputThread, Keeps, ofClass, ProgramThread, Requires, Residual, type Statement, type Subject,
    subjectInput, subjectReceiver, subjectResult, subjectType,
    subjectWhole, Writes, writesNothing, writesWhole } from "../../source/facts.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { Item } from "../../source/items.js";
import type { Span } from "../../source/span.js";
import { parameters, typeParameterCount } from "../../names/bindings/inputs.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Supply } from "./supply.js";
import { type Kind, kindBoolean, kindInt16, kindInt32, kindInt64, kindInt8, kindNever, kindString,
    kindUnion } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import { implicitCopy, supportsCopy } from "../../types/relations/relations.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";

// What is stated about the operation as a whole.
class Whole {
    fails: boolean;
    ends: boolean | null;
    requires: Requires | null;
    independent: boolean | null;
    // The input on whose thread it has to be called.
    thread: uint32 | null;

    constructor(item: Item) {
        this.fails = true;
        this.ends = null;
        this.requires = null;
        this.independent = null;
        this.thread = null;
        for (let position: uint32 = 0; position < item.count(); position += 1) {
            const row = item.at(position);
            const fact = row.fact;
            if (!row.subject.same(subjectWhole)) continue;
            if (is<Fails>(fact)) this.fails = fact.possible;
            else if (is<Ends>(fact)) this.ends = fact.possible;
            else if (is<Requires>(fact)) this.requires = fact;
            else if (is<AnyThread>(fact)) this.independent = true;
            else if (is<ProgramThread>(fact)) this.independent = false;
            else if (is<InputThread>(fact)) {
                this.independent = false;
                this.thread = fact.position;
            }
        }
    }
}

// All rows of one place about its calls. Nothing is true if the function is never called.
class Calls implements ImplicitlyCopyable {
    readonly during: boolean;
    readonly later: boolean;
    readonly foreign: boolean;
    readonly overlapping: boolean;

    constructor(during: boolean, later: boolean, foreign: boolean, overlapping: boolean) {
        this.during = during;
        this.later = later;
        this.foreign = foreign;
        this.overlapping = overlapping;
    }

    and(time: CallTime): Calls {
        return new Calls(this.during || time.same(calledDuring), this.later || time.same(calledLater),
            this.foreign || time.same(calledForeign), this.overlapping || time.same(calledOverlapping));
    }
}

const noCalls = new Calls(false, false, false, false);

// What is stated about one input.
class Stated {
    writes: Writes | null;
    keeps: boolean | null;
    escapes: boolean | null;
    accepts: Accepts | null;
    calls: Calls | null;
    requires: Requires | null;
    values: List<AllowedValue>;
    texts: boolean;
    truths: boolean;
    numbers: boolean;

    constructor(item: Item, subject: Subject, input: uint32) {
        this.writes = null;
        this.keeps = null;
        this.escapes = null;
        this.accepts = null;
        this.calls = null;
        this.requires = null;
        this.values = createList<AllowedValue>();
        this.texts = false;
        this.truths = false;
        this.numbers = false;
        for (let position: uint32 = 0; position < item.count(); position += 1) {
            const row = item.at(position);
            if (row.subject.same(subject) && row.position === input) this.learn(row);
        }
    }

    private learn(this: mut<Stated>, row: Statement): void {
        const fact = row.fact;
        if (is<Writes>(fact)) this.writes = fact;
        else if (is<Keeps>(fact)) this.keeps = fact.possible;
        else if (is<Escapes>(fact)) this.escapes = fact.result;
        else if (is<Accepts>(fact)) this.accepts = fact;
        else if (is<CallTime>(fact)) this.calls = (this.calls ?? noCalls).and(fact);
        else if (is<Requires>(fact)) this.requires = fact;
        else if (is<AllowedText>(fact)) {
            this.texts = true;
            this.allow(fact);
        } else if (is<AllowedTruth>(fact)) {
            this.truths = true;
            this.allow(fact);
        } else if (is<AllowedNumber>(fact)) {
            this.numbers = true;
            this.allow(fact);
        }
    }

    private allow(this: mut<Stated>, value: AllowedValue): void {
        appendRow<AllowedValue>(this.values, value);
    }

    // Without a statement the functions of the input can be called at any time and on every thread.
    called(): CallRule {
        const calls = this.calls;
        const accepts = this.accepts;
        if (calls !== null && !calls.during && !calls.later) return new CallRule(true, false, false, null);
        const stated = calls !== null || accepts !== null;
        if (calls === null) return new CallRule(stated, false, true, "nothing says when and where it calls a function that it gets: calls is missing");
        if (calls.foreign) return new CallRule(true, calls.later, true, "a function that is called on another thread is not supported yet");
        const errors = accepts !== null && accepts.errors;
        return new CallRule(true, calls.later, calls.overlapping, errors ? null : "a function that must not fail is not supported yet");
    }
}

function has(types: Types, type: TypeId, kind: Kind): boolean {
    if (!types.kind(type).same(kindUnion)) return types.kind(type).same(kind);
    for (let arm: uint32 = 0; arm < types.alternativeCount(type); arm += 1) {
        if (types.kind(types.alternative(type, arm)).same(kind)) return true;
    }
    return false;
}

function signed(kind: Kind): boolean {
    return kind.same(kindInt8) || kind.same(kindInt16) || kind.same(kindInt32) || kind.same(kindInt64);
}

// The operation whose contract is made.
export class ExternalHead implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly signature: TypeId;
    // The class of a member.
    readonly owner: TypeId | null;
    readonly receiver: PassingMode | null;

    constructor(node: NodeId, signature: TypeId, owner: TypeId | null, receiver: PassingMode | null) {
        this.node = node;
        this.signature = signature;
        this.owner = owner;
        this.receiver = receiver;
    }
}

// One input of the operation, or its receiver.
class Input implements ImplicitlyCopyable {
    readonly signature: TypeId;
    // Null for the receiver.
    readonly position: uint32 | null;
    readonly access: PassingMode;
    // The operation can fail.
    readonly fails: boolean;
    // It is copied when it is given.
    readonly plain: boolean;

    constructor(signature: TypeId, position: uint32 | null, access: PassingMode, fails: boolean, plain: boolean) {
        this.signature = signature;
        this.position = position;
        this.access = access;
        this.fails = fails;
        this.plain = plain;
    }

    // The type of a receiver is its class, and no statement asks for it.
    has(types: Types, kind: Kind): boolean {
        const position = this.position;
        return position !== null && has(types, types.parameterType(this.signature, position), kind);
    }

    counts(types: Types): boolean {
        const position = this.position;
        return position !== null && signed(types.kind(types.parameterType(this.signature, position)));
    }
}

// The result can have this input as its origin, or a loan that the input carries.
function returned(types: Types, input: Input): boolean {
    const binding = types.resultBinding(input.signature);
    for (let index: uint32 = 0; index < binding.count(); index += 1) {
        const parameter = binding.at(index).parameter;
        const position = input.position;
        if (position === null ? parameter === null : parameter !== null && parameter === position) return true;
    }
    return false;
}

// Whether the statements about one input fit its type and each other.
function agrees(types: Types, input: Input, stated: Stated): boolean {
    const access = input.access;
    const writes = stated.writes;
    if (writes !== null && (writes.success.changes() || writes.error.changes()) && !access.mutable()) return false;
    if (writes !== null && writes.error.changes() && !input.fails) return false;
    if ((stated.keeps ?? false) && !access.owned()) return false;
    const out = returned(types, input);
    const lent = access.mutable() || (!access.owned() && !input.plain);
    if (stated.escapes === null ? lent || out : stated.escapes !== out) return false;
    if (stated.requires !== null && is<AboveMinimum>(stated.requires.condition) && !input.counts(types)) return false;
    if ((stated.texts && !input.has(types, kindString)) || (stated.truths && !input.has(types, kindBoolean))) return false;
    const calls = stated.calls;
    const accepts = stated.accepts;
    if (input.position === null) return calls === null && accepts === null;
    if (accepts !== null && accepts.passes && !input.fails) return false;
    if (calls === null || !calls.later) return true;
    return access.owned() && (stated.keeps ?? true);
}

function rule(input: Input, stated: owned<Stated>): ParameterRule {
    const access = input.access;
    const writes = stated.writes;
    const first = !access.mutable() ? writesNothing : writes === null ? writesWhole : writes.success;
    const second = !access.mutable() || !input.fails ? writesNothing : writes === null ? writesWhole : writes.error;
    const retained = access.owned() && (stated.keeps ?? true);
    const condition = stated.requires === null ? null : stated.requires.condition;
    const called = stated.called();
    const every = rowCount(stated.values) === 0;
    const empty = createList<AllowedValue>();
    const values = move(stated.values);
    stated.values = move(empty);
    return new ParameterRule(new Writes(first, second), new Passing(retained, input.plain), condition, called, every ? null : move(values));
}

// Statements about the whole or about inputs that this operation does not have.
function placed(item: Item, count: uint32, generic: uint32, method: boolean): boolean {
    for (let position: uint32 = 0; position < item.count(); position += 1) {
        const row = item.at(position);
        const fact = row.fact;
        if (ofClass(fact) || (row.subject.same(subjectReceiver) && !method)) return false;
        if (row.subject.same(subjectType)) {
            if (row.position >= generic) return false;
            continue;
        }
        // How many places the result has is known when all headers are.
        if (!row.subject.same(subjectResult) && (row.subject.same(subjectInput) ? row.position >= count : row.position !== 0)) return false;
        if (is<InputThread>(fact) && fact.position >= count) return false;
    }
    return true;
}

// The places of the result with a statement. Null if the work is refused.
function placeRules(item: Item, reports: mut<Reports>, site: Span): List<PlaceRule> | null {
    let rules = createList<PlaceRule>();
    let known = new PairIndex();
    for (let position: uint32 = 0; position < item.count(); position += 1) {
        const row = item.at(position);
        if (!row.subject.same(subjectResult) || known.insert(row.position, 0, 0) !== null) continue;
        if (!reports.admitWork(chargeHeaders, item.count(), site)) return null;
        const stated = new Stated(item, subjectResult, row.position);
        appendRow(rules, new PlaceRule(row.position, stated.called()));
    }
    return move(rules);
}

// Null for a function and a constructor, and if the statements do not fit.
function receiverRule(head: ExternalHead, types: Types, item: Item, fails: boolean, copied: boolean): ParameterRule | null {
    if (head.receiver === null) return null;
    const input = new Input(head.signature, null, head.receiver, fails, copied);
    let stated = new Stated(item, subjectReceiver, 0);
    return agrees(types, input, stated) ? rule(input, move(stated)) : null;
}

// Null if the declaration has no statements, or if they do not fit. The finding says where.
function statedOf(bindings: Bindings, head: ExternalHead, types: Types, reports: mut<Reports>): ExternalRules | null {
    const syntax = bindings.syntax();
    const node = head.node;
    const signature = head.signature;
    const position = syntax.items.placed(node.position);
    const site = syntax.span(node);
    if (position === null) {
        reports.report(Finding.plain(issueEXTERNAL01, site, null));
        return null;
    }
    const item = syntax.items.at(position);
    const list = parameters(syntax, node);
    if (list === null) throw new Error("Expected external routine");
    const count = types.parameterCount(signature);
    if (!reports.admitWork(chargeHeaders, count + 1, site) || !reports.admitWork(chargeHeaders, item.count(), site)) return null;
    const whole = new Whole(item);
    const requires = whole.requires;
    const independent = whole.independent;
    const result = types.resultType(signature);
    const ends = types.open(result) ? whole.ends : !types.kind(result).same(kindNever);
    if (!placed(item, count, typeParameterCount(syntax, node), head.receiver !== null) || requires === null || is<AboveMinimum>(requires.condition) || independent === null
        || (whole.ends !== null && ends !== null && whole.ends !== ends)) {
        reports.report(Finding.plain(issueEXTERNAL02, site, null));
        return null;
    }
    let rules = createList<ParameterRule>();
    let unsupported: string | null = whole.thread !== null ? "a function that belongs to the thread of an input is not supported yet"
        : null;
    let valid = true;
    const copied = head.owner !== null && supportsCopy(types, head.owner, implicitCopy, reports, site);
    const receiver = receiverRule(head, types, item, whole.fails, copied);
    if (receiver === null && head.receiver !== null) {
        reports.report(Finding.plain(issueEXTERNAL02, site, null));
        return null;
    }
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        let stated = new Stated(item, subjectInput, slot);
        const type = types.parameterType(signature, slot);
        const plain = supportsCopy(types, type, implicitCopy, reports, site);
        if (reports.stopped()) return null;
        const input = new Input(signature, slot, types.parameterAccess(signature, slot), whole.fails, plain);
        if (!agrees(types, input, stated)) {
            const parameter = syntax.child(node, list.first + slot);
            if (!reports.report(Finding.plain(issueEXTERNAL02, syntax.span(parameter), site))) return null;
            valid = false;
        }
        // It can be called, but every argument is refused, so that no program relies on it.
        if (stated.numbers) unsupported = unsupported ?? "a list of allowed numbers is not supported yet";
        appendRow(rules, rule(input, move(stated)));
    }
    const places = placeRules(item, reports, site);
    if (!valid || places === null) return null;
    const condition = requires.condition;
    const effects = new OperationRule(whole.fails, ends, independent, is<Residual>(condition) ? condition.text : null, unsupported);
    return new ExternalRules(item.id, item.place.start !== null, effects, move(receiver), new InputRules(move(rules), move(places)));
}

// The contract of a declaration, or null with a finding.
export function contractOf(bindings: Bindings, head: ExternalHead, types: Types, reports: mut<Reports>): ExternalRules | null {
    const rules = statedOf(bindings, head, types, reports);
    if (rules === null) return null;
    const site = bindings.syntax().span(head.node);
    const lender = rules.receiver === null || rules.receiver.plain ? null : head.receiver;
    const supplied = new Supply(head.signature, lender, site).complete(types, reports);
    if (supplied === null) return null;
    if (supplied) return move(rules);
    reports.report(Finding.plain(issueEXTERNAL02, site, null));
    return null;
}
