import { Kind, kindFloat64, kindInt32, kindUInt32, kindUnion, numeric, floating } from "../types/domains.js";
import { legacyKind, legacyUngroup, formAssign, formCoalesce, formConditional, formConst,
    formGroupedExpression, formIndex, formLet, formReturn, formStrictEqual, formStrictNotEqual,
    formUnaryMinus, formUnaryPlus } from "../syntax/legacy.js";
import { chargeAlternatives, chargeCandidate } from "../diagnostics/dimensions.js";
import { issueNUM01, issueNUM02 } from "../diagnostics/codes.js";
import { domainFloat64, domainInt32, type NumericDomain } from "../names/standard.js";
import { typeName } from "../types/type-names.js";
import { actCoalesce, actConditional, actGroup, actLiteralSign } from "./action-kinds.js";
import type { Headers } from "../signatures/headers.js";
import { type NodeId } from "../syntax/node.js";
import { type TypeId } from "../types/type-rows.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { comparison, type NumericOperator, shift } from "../syntax/operators.js";
import type { NumericToken } from "../platform/vocabulary.js";
import type { Span } from "../source/span.js";
import { move, Error, type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import type { Syntax } from "../syntax/tree.js";
import { type Types } from "../types/formation.js";
import { Literal, readLiteral } from "../types/literals.js";
import type { NumericBits } from "../platform/bits.js";
import { encodeLiteral } from "../types/numbers.js";
import type { PendingArrow } from "./closures.js";
import type { BodyBuilder } from "./contexts.js";
import { evaluation } from "./call-actions.js";

class Fit implements ImplicitlyCopyable {
    readonly domain: NumericDomain;
    readonly bits: NumericBits;

    constructor(domain: NumericDomain, bits: NumericBits) {
        this.domain = domain;
        this.bits = bits;
    }
}

export class PendingLiteral {
    private value: Literal;
    negative: boolean;

    constructor(floating: boolean) {
        this.value = new Literal(floating);
        this.negative = false;
    }

    read(this: mut<PendingLiteral>, syntax: Syntax, node: NodeId, reports: mut<Reports>): boolean {
        const span = syntax.span(node);
        if (readLiteral(this.value, syntax.fileOf(node).parsed.unit().text(), span)) return true;
        reports.report(Finding.difference(issueNUM01, span, null, "Numeric", this.form()));
        return false;
    }

    defaultDomain(): NumericDomain { return this.value.floating ? domainFloat64 : domainInt32; }
    floating(): boolean { return this.value.floating; }
    private form(): NumericToken { return this.value.floating ? "Float" : "Integer"; }

    private fit(domain: NumericDomain): Fit | null {
        const bits = encodeLiteral(this.value, this.negative, domain);
        return bits === null ? null : new Fit(domain, bits);
    }

    private choose(types: Types, destination: TypeId | null, reports: mut<Reports>, site: Span, diagnose: boolean): Fit | null {
        const preferred = this.defaultDomain();
        const kind = destination === null ? new Kind(preferred) : types.kind(destination);
        let selected: Fit | null = null;
        let ambiguous = false;
        if (destination !== null && kind.same(kindUnion)) {
            const count = types.alternativeCount(destination);
            if (!reports.admitWork(chargeAlternatives, count, site)) return null;
            for (let index: uint32 = 0; index < count; index += 1) {
                const domain = numeric(types.kind(types.alternative(destination, index)));
                if (domain === null) continue;
                const result = this.fit(domain);
                if (result === null) continue;
                if (domain.same(preferred)) return result;
                if (selected === null) selected = result;
                else ambiguous = true;
            }
        } else {
            const domain = numeric(kind);
            if (domain !== null) selected = this.fit(domain);
        }
        if (!ambiguous && selected !== null) return selected;
        if (diagnose && !reports.stopped()) {
            reports.report(Finding.difference(ambiguous ? issueNUM02 : issueNUM01, site, null, typeName(kind), this.form()));
        }
        return null;
    }

    rank(types: Types, destination: TypeId, reports: mut<Reports>, site: Span): uint32 | null {
        const selected = this.choose(types, destination, reports, site, false);
        if (selected === null) return null;
        const inclusion: uint32 = types.kind(destination).same(kindUnion) ? 1 : 0;
        return selected.domain.same(this.defaultDomain()) ? inclusion : inclusion + 2;
    }

    conversionInput(domain: NumericDomain): NumericDomain {
        return this.value.floating && !floating(domain) ? domainFloat64 : domain;
    }

    commit(syntax: Syntax, builder: mut<BodyBuilder>, types: mut<Types>, node: NodeId, expected: TypeId | null,
        reports: mut<Reports>): boolean {
        const site = syntax.span(node);
        const selected = this.choose(types, expected, reports, site, true);
        if (selected === null || reports.stopped()) return false;
        const type = types.primitive(new Kind(selected.domain));
        let cursor = node;
        while (legacyKind(syntax, cursor).same(formGroupedExpression) || legacyKind(syntax, cursor).same(formUnaryMinus)
            || legacyKind(syntax, cursor).same(formUnaryPlus)) {
            const action = legacyKind(syntax, cursor).same(formGroupedExpression) ? actGroup : actLiteralSign;
            builder.decide(cursor, evaluation(action, type));
            cursor = syntax.child(cursor, 0);
        }
        const literalAction = builder.output.ops.addNumericAction(type, selected.bits);
        builder.decide(cursor, literalAction);
        return true;
    }
}

export class ChoiceArm implements ImplicitlyCopyable {
    readonly site: NodeId;
    private readonly value: TypeId | null;
    private readonly pair: uint32 | null;

    private constructor(site: NodeId, value: TypeId | null, pair: uint32 | null) {
        this.site = site;
        this.value = value;
        this.pair = pair;
    }

    static leaf(site: NodeId, value: TypeId): ChoiceArm { return new ChoiceArm(site, value, null); }

    static retain(syntax: Syntax, builder: mut<BodyBuilder>, node: NodeId, present: TypeId | null,
        operands: PendingOperands | null): ChoiceArm | null {
        const pair = ChoiceArms.from(syntax, builder, node, present, operands);
        return pair === null ? null : new ChoiceArm(node, null, builder.preparation.retainChoice(pair));
    }

    nested(): boolean { return this.pair !== null; }

    arms(builder: BodyBuilder): ChoiceArms {
        if (this.pair === null) throw new Error("Expected nested choice");
        return builder.preparation.choice(this.pair);
    }

    type(): TypeId {
        if (this.value === null) throw new Error("Expected typed arm");
        return this.value;
    }
}

export class ChoiceArms implements ImplicitlyCopyable {
    private readonly left: ChoiceArm;
    private readonly right: ChoiceArm;

    private constructor(left: ChoiceArm, right: ChoiceArm) {
        this.left = left;
        this.right = right;
    }

    static from(syntax: Syntax, builder: BodyBuilder, node: NodeId, present: TypeId | null,
        operands: PendingOperands | null): ChoiceArms | null {
        const slot = syntax.childCount(node) - 2;
        const first = syntax.child(node, slot);
        const second = syntax.child(node, slot + 1);
        const left = operands === null ? null : operands.choice(slot);
        const right = operands === null ? null : operands.choice(slot + 1);
        const supplied = present ?? builder.actionType(first);
        const other = builder.actionType(second);
        const firstArm = left ?? (supplied === null ? null : ChoiceArm.leaf(first, supplied));
        const secondArm = right ?? (other === null ? null : ChoiceArm.leaf(second, other));
        return firstArm === null || secondArm === null ? null : new ChoiceArms(firstArm, secondArm);
    }

    static joined(syntax: Syntax, builder: BodyBuilder, types: Types, site: NodeId, actual: TypeId,
        formal: TypeId): ChoiceArms | null {
        if (!builder.preparation.inspectingArguments() || !types.kind(actual).same(kindUnion) || !types.kind(formal).same(kindUnion)) return null;
        const node = legacyUngroup(syntax, site);
        const action = builder.action(node);
        if ((action === null || (!action.kind.same(actConditional) && !action.kind.same(actCoalesce))) || action.type.position !== actual.position) return null;
        return ChoiceArms.from(syntax, builder, node, action.kind.same(actCoalesce) ? builder.output.ops.coalesce.get(action).present : null, null);
    }

    private queue(pending: mut<List<ChoiceArm>>): void {
        appendRow(pending, this.right);
        appendRow(pending, this.left);
    }

    mismatch(syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, formal: TypeId, site: Span,
        reports: mut<Reports>): ChoiceArm | null {
        if (!reports.admitWork(chargeCandidate, 1, site)) return null;
        let pending = createList<ChoiceArm>();
        this.queue(pending);
        while (rowCount(pending) !== 0) {
            if (!reports.admitWork(chargeCandidate, 1, site)) return null;
            const arm = popRow(pending);
            if (arm.nested()) {
                arm.arms(builder).queue(pending);
                continue;
            }
            if (builder.fit(syntax, headers, arm.site, formal, arm.type(), null, reports)) continue;
            if (reports.stopped() || builder.preparation.pending()) return null;
            const joined = ChoiceArms.joined(syntax, builder, headers.types(), arm.site, arm.type(), formal);
            if (joined === null) return arm;
            if (!reports.admitWork(chargeCandidate, 1, site)) return null;
            joined.queue(pending);
        }
        return null;
    }
}

class OperandRange<Value> {
    readonly first: uint32;
    private values: List<Value | null>;

    constructor(first: uint32) {
        this.first = first;
        this.values = createList<Value | null>();
    }

    prepare(this: mut<OperandRange<Value>>, slot: owned<uint32>): mut<List<Value | null>> {
        const index = slot - this.first;
        while (rowCount(this.values) < index) appendRow<Value | null>(this.values, null);
        return this.values;
    }

    extendsPast(limit: uint32): boolean { return rowCount(this.values) > limit - this.first; }

    pop(this: mut<OperandRange<Value>>): Value | null { return popRow(this.values); }

    covers(slot: uint32): boolean {
        return slot >= this.first && slot - this.first < rowCount(this.values);
    }

    at(slot: owned<uint32>): borrow<Value | null> {
        return rowAt(this.values, slot - this.first);
    }
}

export class PendingOperands {
    private end: uint32;
    private literals: OperandRange<PendingLiteral> | null;
    private arrows: OperandRange<PendingArrow> | null;
    private choices: OperandRange<ChoiceArm> | null;

    constructor() {
        this.end = 0;
        this.literals = null;
        this.arrows = null;
        this.choices = null;
    }

    private advance(this: mut<PendingOperands>, slot: uint32): void {
        if (slot < this.end) throw new Error("Repeated pending argument");
        this.end = slot + 1;
    }

    addLiteral(this: mut<PendingOperands>, slot: uint32, value: owned<PendingLiteral>): void {
        this.advance(slot);
        if (this.literals === null) this.literals = new OperandRange<PendingLiteral>(slot);
        appendRow<PendingLiteral | null>(this.literals.prepare(slot), move(value));
    }

    addArrow(this: mut<PendingOperands>, slot: uint32, value: PendingArrow): void {
        this.advance(slot);
        if (this.arrows === null) this.arrows = new OperandRange<PendingArrow>(slot);
        appendRow<PendingArrow | null>(this.arrows.prepare(slot), value);
    }

    addChoice(this: mut<PendingOperands>, slot: uint32, value: ChoiceArm): void {
        if (!value.nested()) throw new Error("Expected deferred pair");
        this.advance(slot);
        if (this.choices === null) this.choices = new OperandRange<ChoiceArm>(slot);
        appendRow<ChoiceArm | null>(this.choices.prepare(slot), value);
    }

    hasArrows(): boolean { return this.arrows !== null; }

    mark(): uint32 { return this.end; }

    rewind(this: mut<PendingOperands>, limit: uint32): void {
        if (limit > this.end) throw new Error("Invalid operand prefix");
        if (this.literals !== null) {
            if (limit <= this.literals.first) this.literals = null;
            else while (this.literals.extendsPast(limit)) this.literals.pop();
        }
        if (this.arrows !== null) {
            if (limit <= this.arrows.first) this.arrows = null;
            else while (this.arrows.extendsPast(limit)) this.arrows.pop();
        }
        if (this.choices !== null) {
            if (limit <= this.choices.first) this.choices = null;
            else while (this.choices.extendsPast(limit)) this.choices.pop();
        }
        this.end = limit;
    }

    hasLiteral(slot: uint32): boolean {
        return this.literals !== null && this.literals.covers(slot) && this.literals.at(slot) !== null;
    }

    literal(slot: owned<uint32>): borrow<PendingLiteral> {
        if (this.literals === null) throw new Error("Missing literal range");
        const value = this.literals.at(slot);
        if (value === null) throw new Error("Missing pending literal");
        return value;
    }

    arrow(slot: uint32): PendingArrow | null {
        if (this.arrows === null || !this.arrows.covers(slot)) return null;
        return this.arrows.at(slot);
    }

    choice(slot: uint32): ChoiceArm | null {
        if (this.choices === null || !this.choices.covers(slot)) return null;
        return this.choices.at(slot);
    }

    has(slot: uint32): boolean {
        return this.hasLiteral(slot) || this.arrow(slot) !== null || this.choice(slot) !== null;
    }
}

export function resolveOperands(syntax: Syntax, builder: mut<BodyBuilder>, types: mut<Types>, site: NodeId,
    pending: PendingOperands, expected: TypeId | null, operator: NumericOperator | null, reports: mut<Reports>): void {
    const kind = legacyKind(syntax, site);
    const count = syntax.childCount(site);
    const equality = kind.same(formStrictEqual) || kind.same(formStrictNotEqual);
    let context = kind.same(formLet) || kind.same(formConst) || kind.same(formAssign) || kind.same(formReturn)
        || kind.same(formConditional) || kind.same(formCoalesce) || operator !== null ? expected : null;
    if (context !== null && !types.kind(context).same(kindUnion) && !types.kind(context).numeric()) context = null;
    const shifted = operator !== null && shift(operator);
    if (operator !== null && context !== null && (comparison(operator) || !types.kind(context).numeric())) context = null;
    if (equality || (kind.same(formCoalesce) && context === null) || (operator !== null && !shifted && count === 2)) {
        const left = pending.hasLiteral(0);
        if (left && pending.hasLiteral(1)) {
            if (context === null) context = types.primitive(pending.literal(0).floating() || pending.literal(1).floating() ? kindFloat64 : kindInt32);
        } else {
            const other = builder.action(syntax.child(site, left ? 1 : 0));
            context = other !== null && types.kind(other.type).numeric() ? other.type : null;
        }
    }
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        if (!pending.hasLiteral(slot)) continue;
        const value = pending.literal(slot);
        const target = (shifted || kind.same(formIndex)) && slot === 1 ? types.primitive(kindUInt32)
            : kind.same(formConditional) && slot === 0 ? null : context;
        value.commit(syntax, builder, types, syntax.child(site, slot), target, reports);
        if (reports.stopped()) return;
    }
}
