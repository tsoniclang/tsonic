import { PairIndex } from "../../base/identity/pair-index.js";
import { IdList } from "../../base/identity/list.js";
import {
    issueACCESS01,
    issueACCESS02,
    issueBODY04,
    issueCAP04,
    issueFINISH03,
    issueLOAN01,
    issueMOVE01,
} from "../../diagnostics/codes.js";
import { Advice } from "../../diagnostics/detail.js";
import { chargeAccess } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { is, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { kindAbsence, kindNever, kindVariable } from "../../types/domains/domains.js";
import type { Subject } from "../../types/formation/bounds.js";
import { explicitCopy, implicitCopy, supportsCopy } from "../../types/relations/relations.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";
import { Scalar } from "../../types/domains/value.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import {
    ArrowValue,
    Building,
    Choice,
    DirectCall,
    Element,
    type ExpressionId,
    Faulty,
    QuotedRead,
    Present,
    Projection,
    Read,
    type Meaning,
    ModuleRead,
    Shown,
    Transfer,
    ValueCall,
    View,
    type TypedExpression,
    ResourceCall,
} from "../rows/expressions.js";
import { term } from "./findings.js";
import { calledSignature, mayLend, rights } from "./places.js";

const onlyMove = "Write move(…) to give it away. A return does not do that by itself either.";
const moveOrCopy =
    "Write move(…) to give it away, or value.clone() to keep it. A return does not do that by itself either.";
const onlyCopy = "It cannot be given away from here. Write value.clone().";
const openType =
    "T can be a type that is not copied. Write <T extends Clone> and value.clone(), lend it with borrow<T>, or take it as owned<T>.";
const made = "The value is made here, and only a place that exists longer can be lent. Give the value itself.";
const maybePlace =
    "A place that may be missing cannot be lent for change. Give the test and the place in two functions, or give the position of the item or null.";
const neither = "It can neither be given away from here nor copied. Lend it with borrow<T>, or make a new value.";

export class Explicit implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly callee: NodeId;
    readonly source: NodeId;
    readonly moving: boolean;

    constructor(node: NodeId, callee: NodeId, source: NodeId, moving: boolean) {
        this.node = node;
        this.callee = callee;
        this.source = source;
        this.moving = moving;
    }

    select(context: Context, rows: mut<TypedRows>, operand: ExpressionId, reports: mut<Reports>): ExpressionId | null {
        const value: TypedExpression = rows.expressions.at(operand);
        const form = value.meaning;
        if (is<Faulty>(form)) {
            return null;
        }
        // The check of the fields says that an object under construction stays where it is.
        if (is<Building>(form)) {
            return operand;
        }
        const syntax = context.bindings.syntax();
        const site = syntax.span(this.source);
        if (this.moving) {
            const self = rows.locals.self();
            if (
                self !== null &&
                is<Read>(form) &&
                form.local.same(self) &&
                context.bindings.hasFinishDecorator(context.declaration)
            ) {
                const owner = context.bindings.definition(context.declaration);
                reports.report(Finding.plain(issueFINISH03, site, syntax.span(owner)));
                return null;
            }
            if (!rights(context, rows, value).movable) {
                reports.report(
                    Finding.plain(
                        issueMOVE01,
                        site,
                        syntax.span(is<QuotedRead>(form) ? form.declaration : this.callee),
                    ),
                );
                return null;
            }
        } else if (
            !supportsCopy(
                context.headers.types(),
                context.flow.observed(context.headers.types(), rows, operand, context.scope),
                explicitCopy,
                reports,
                site,
            )
        ) {
            if (!reports.stopped()) {
                reports.report(
                    Finding.plain(issueCAP04, site, syntax.span(is<QuotedRead>(form) ? form.declaration : this.callee)),
                );
            }
            return null;
        }
        const result = rows.expression(this.node, value.type, new Transfer(operand, this.moving));
        if (rows.changes(operand)) {
            rows.change(result);
        }
        return result;
    }
}

// The invocation itself takes the owner. A producer that already returns an owner needs no second move.
export function takeCallee(
    context: Context,
    rows: mut<TypedRows>,
    id: ExpressionId,
    reports: mut<Reports>,
): ExpressionId | null {
    const value: TypedExpression = rows.expressions.at(id);
    const form = value.meaning;
    if (is<Present>(form)) {
        if (form.temporary) {
            return id;
        }
    } else if (!is<Read | Element | Projection | View>(form) && rights(context, rows, value).content.owned()) {
        return id;
    }
    return new Explicit(value.node, value.node, value.node, true).select(context, rows, id, reports);
}

// What to write if a value is used where one of its own is needed.
function handing(
    context: Context,
    value: TypedExpression,
    observed: Subject,
    movable: boolean,
    reports: mut<Reports>,
): string {
    const site = context.bindings.syntax().span(value.node);
    const copyable = supportsCopy(context.headers.types(), observed, explicitCopy, reports, site);
    if (movable) {
        return copyable ? moveOrCopy : onlyMove;
    }
    if (context.headers.types().kind(value.type).same(kindVariable)) {
        return openType;
    }
    return copyable ? onlyCopy : neither;
}

function ownedValue(context: Context, rows: TypedRows, id: ExpressionId, reports: mut<Reports>): boolean {
    const value: TypedExpression = rows.expressions.at(id);
    const form = value.meaning;
    // See the check of the fields.
    if (is<Building>(form)) {
        return true;
    }
    const access = rights(context, rows, value);
    if (is<Present>(form)) {
        if (form.temporary) {
            return true;
        }
    } else if (access.content.owned() && !is<Read | Element | Projection | View>(form)) {
        return true;
    }
    const types = context.headers.types();
    const syntax = context.bindings.syntax();
    const site = syntax.span(value.node);
    const observed = context.flow.observed(types, rows, id, context.scope);
    if (mayLend(form)) {
        if (access.content.read() && supportsCopy(types, observed, implicitCopy, reports, site)) {
            return true;
        }
        if (!reports.stopped()) {
            reports.report(Finding.plain(issueLOAN01, site, null));
        }
        return false;
    }
    if (supportsCopy(types, observed, implicitCopy, reports, site)) {
        return true;
    }
    if (reports.stopped()) {
        return false;
    }
    const advice = handing(context, value, observed, access.movable, reports);
    if (reports.stopped()) {
        return false;
    }
    const detail = new Advice(issueBODY04.diagnostic, "Copy", term(context, value.type), advice);
    reports.report(Finding.advised(detail, site, syntax.span(access.site)));
    return false;
}

// The part whose storage this value has.
function within(form: Meaning): ExpressionId | null {
    if (is<Present>(form)) {
        return form.source;
    }
    if (is<Shown>(form)) {
        return form.source;
    }
    if (is<Element>(form)) {
        return form.base;
    }
    if (is<Projection>(form)) {
        return form.base;
    }
    if (is<View>(form)) {
        return form.base;
    }
    return null;
}

// A written `null` can be lent for reading. Nobody owns it, and it is there as long as the program.
function writtenNull(form: Meaning): boolean {
    return is<Scalar>(form) && form.kind.same(kindAbsence);
}

// Only a direct origin needs the input's own storage. A carried origin refers to a loan inside it.
export function lasting(context: Context, rows: TypedRows, source: ExpressionId, reports: mut<Reports>): boolean {
    let pending = new IdList<TypedExpression>();
    let seen = new PairIndex();
    pending.append(source);
    while (pending.count() !== 0) {
        const id = pending.pop();
        if (seen.insert(id.position, 0, 0) !== null) {
            continue;
        }
        const value = rows.expressions.at(id);
        const site = context.bindings.syntax().span(value.node);
        if (!reports.admitWork(chargeAccess, 1, site)) {
            return false;
        }
        const form = value.meaning;
        if (is<Read | ModuleRead | Building>(form) || writtenNull(form)) {
            continue;
        }
        const base = within(form);
        if (base !== null) {
            pending.append(base);
            continue;
        }
        if (is<Choice>(form)) {
            const test = rows.known.test(rows.expressions, form.test);
            if (test === null || !test) {
                pending.append(form.no);
            }
            if (test === null || test) {
                pending.append(form.yes);
            }
            continue;
        }
        if (is<DirectCall | ValueCall>(form)) {
            const receiver = is<DirectCall>(form) ? form.target.header.receiver : null;
            const first = is<DirectCall>(form) ? form.first : form.first;
            const binding = context.headers.types().resultBinding(calledSignature(rows, form));
            if (!binding.access.value()) {
                if (!reports.admitWork(chargeAccess, binding.count(), site)) {
                    return false;
                }
                for (let n = binding.count(); n > 0; n -= 1) {
                    const origin = binding.at(n - 1);
                    if (origin.carried) {
                        continue;
                    }
                    const input = origin.parameter;
                    const slot: uint32 = input === null ? 0 : receiver === null ? input : input + 1;
                    pending.append(rows.argument(first, slot));
                }
                continue;
            }
        }
        if (is<ResourceCall>(form) && form.operation.effect.lends) {
            pending.append(rows.argument(form.first, 0));
            continue;
        }
        reports.report(Finding.plain(issueLOAN01, site, null));
        return false;
    }
    return true;
}

// Whether a call gives this reading input a copy. The copy ends with the call, so an input that the result names is lent.
export function copiesInput(
    context: Context,
    signature: TypeId,
    position: uint32,
    site: Span,
    reports: mut<Reports>,
): boolean {
    const types = context.headers.types();
    const input = types.input(signature, position);
    if (!input.access.read() || !supportsCopy(types, context.declared(input.type), implicitCopy, reports, site)) {
        return false;
    }
    const binding = types.resultBinding(signature);
    for (let n: uint32 = 0; n < binding.count(); n += 1) {
        const parameter = binding.at(n).parameter;
        if (parameter !== null && parameter === position) {
            return false;
        }
    }
    return true;
}

// What a conversion to an interface gets.
function bare(rows: TypedRows, id: ExpressionId): ExpressionId {
    const form = rows.expressions.at(id).meaning;
    return is<Shown>(form) ? form.source : id;
}

// No grant or flow change. An overload trial and the selected call use the same place test.
function exactPlace(context: Context, value: TypedExpression, type: TypeId): boolean {
    if (!value.type.same(type)) {
        return false;
    }
    const meaning = value.meaning;
    if (!is<View>(meaning)) {
        return true;
    }
    // A type parameter can be a tagged union or absence even on a narrowed path.
    const types = context.headers.types();
    return meaning.payload && !types.kind(value.type).same(kindAbsence) && !types.arbitrary(value.type);
}

export function writableInput(context: Context, rows: TypedRows, value: TypedExpression, type: TypeId): boolean {
    if (context.headers.types().kind(value.type).same(kindNever)) {
        return true;
    }
    return exactPlace(context, value, type) && (rights(context, rows, value).writable || is<ArrowValue>(value.meaning));
}

export class Grant implements ImplicitlyCopyable {
    readonly mode: PassingMode;
    readonly type: TypeId;
    // An argument can be a temporary. A binding has to outlive its expression.
    private readonly argument: boolean;
    private readonly parameter: NodeId | null;

    private constructor(mode: PassingMode, type: TypeId, argument: boolean, parameter: NodeId | null) {
        this.mode = mode;
        this.type = type;
        this.argument = argument;
        this.parameter = parameter;
    }

    static binding(mode: PassingMode, type: TypeId): Grant {
        return new Grant(mode, type, false, null);
    }

    // The parameter of a function value has no place in a source.
    static argument(mode: PassingMode, type: TypeId, parameter: NodeId | null): Grant {
        return new Grant(mode, type, true, parameter);
    }

    // An exclusive request for the entire wrapper can replace it even on a narrowed path.
    source(rows: TypedRows, id: ExpressionId): ExpressionId {
        const view = rows.expressions.at(id).meaning;
        if (this.mode.mutable() && is<View>(view) && rows.expressions.at(view.base).type.same(this.type)) {
            return view.base;
        }
        return id;
    }

    accepts(context: Context, rows: TypedRows, given: ExpressionId, reports: mut<Reports>): boolean {
        const id = bare(rows, given);
        const value: TypedExpression = rows.expressions.at(id);
        const choice = value.meaning;
        if (!is<Choice>(choice) || (this.argument && !this.mode.owned())) {
            return this.direct(context, rows, id, value.node, reports);
        }
        let alternatives = new IdList<TypedExpression>();
        alternatives.append(choice.no);
        alternatives.append(choice.yes);
        let valid = true;
        while (alternatives.count() !== 0) {
            const source = bare(rows, alternatives.pop());
            const arm: TypedExpression = rows.expressions.at(source);
            const next = arm.meaning;
            if (is<Choice>(next)) {
                alternatives.append(next.no);
                alternatives.append(next.yes);
            } else if (this.mode.owned() && is<Present>(next) && is<Choice>(rows.expressions.at(next.source).meaning)) {
                alternatives.append(next.source);
            } else if (!this.direct(context, rows, source, arm.node, reports)) {
                valid = false;
                if (reports.stopped() || this.argument || !this.mode.owned()) {
                    return false;
                }
            }
        }
        return valid;
    }

    direct(context: Context, rows: TypedRows, id: ExpressionId, written: NodeId, reports: mut<Reports>): boolean {
        const value: TypedExpression = rows.expressions.at(id);
        if (is<Faulty>(value.meaning)) {
            return false;
        }
        // Nothing arrives.
        if (context.headers.types().kind(value.type).same(kindNever)) {
            return true;
        }
        if (this.mode.owned()) {
            return ownedValue(context, rows, id, reports);
        }
        const syntax = context.bindings.syntax();
        const site = syntax.span(written);
        const access = rights(context, rows, value);
        const meaning = value.meaning;
        const parameter = this.parameter;
        const related = parameter === null ? null : syntax.span(parameter);
        if (this.mode.mutable() && access.writable && !exactPlace(context, value, this.type)) {
            reports.report(Finding.plain(issueACCESS02, site, related));
            return false;
        }
        if (!this.argument) {
            if (
                this.mode.mutable()
                    ? access.writable
                    : is<Read | Projection | Element | Building | View | Present>(meaning) ||
                      writtenNull(meaning) ||
                      !access.content.owned()
            ) {
                return true;
            }
            reports.report(Finding.hinted(issueLOAN01, site, null, writtenNull(meaning) ? maybePlace : made));
            return false;
        }
        if (this.mode.read()) {
            return true;
        }
        if (writableInput(context, rows, value, this.type)) {
            return true;
        }
        const issue = access.writable ? issueACCESS02 : issueACCESS01;
        reports.report(Finding.plain(issue, site, related));
        return false;
    }
}
