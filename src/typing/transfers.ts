import { PairIndex } from "../base/pair-index.js";
import { IdList } from "../base/id-list.js";
import { issueACCESS01, issueACCESS02, issueBODY04, issueCAP04, issueFINISH03, issueLOAN01, issueMOVE01 } from "../diagnostics/codes.js";
import { chargeAccess } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { CallableHeader } from "../signatures/publication.js";
import type { NodeId } from "../syntax/node.js";
import { explicitCopy, implicitCopy, supportsCopy } from "../types/relations.js";
import { typeName } from "../types/type-names.js";
import type { PassingMode, TypeId } from "../types/type-rows.js";
import type { TypedRows } from "./body.js";
import type { Context } from "./context.js";
import { Building, Choice, DirectCall, Element, type ExpressionId, Faulty, Present, Projection, Read, Transfer, View, type TypedExpression } from "./expressions.js";
import { rights } from "./places.js";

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
        if (is<Faulty>(form)) return null;
        const syntax = context.bindings.syntax();
        const site = syntax.span(this.source);
        if (this.moving) {
            const self = rows.locals.self();
            const decorator = context.bindings.decorator(context.declaration);
            if (self !== null && is<Read>(form) && form.local.same(self)
                && decorator !== null && decorator.isFinishDecorator()) {
                const owner = context.bindings.definition(context.declaration);
                reports.report(Finding.plain(issueFINISH03, site, syntax.span(owner)));
                return null;
            }
            if (!rights(context, rows, value).movable) {
                reports.report(Finding.plain(issueMOVE01, site, syntax.span(this.callee)));
                return null;
            }
        } else if (!supportsCopy(context.headers.types(), value.type, explicitCopy, reports, site)) {
            if (!reports.stopped()) reports.report(Finding.plain(issueCAP04, site, syntax.span(this.callee)));
            return null;
        }
        return rows.expression(this.node, value.type, new Transfer(operand, this.moving));
    }
}

function ownedValue(context: Context, rows: TypedRows, value: TypedExpression, reports: mut<Reports>): boolean {
    const form = value.meaning;
    const access = rights(context, rows, value);
    if (is<Present>(form)) {
        if (form.temporary) return true;
    } else if (access.content.owned() && !is<Read | Building | Element | Projection | View>(form)) return true;
    const types = context.headers.types();
    const syntax = context.bindings.syntax();
    const site = syntax.span(value.node);
    if (is<DirectCall>(form)) {
        if (access.content.read() && supportsCopy(types, value.type, implicitCopy, reports, site)) return true;
        if (!reports.stopped()) reports.report(Finding.plain(issueLOAN01, site, null));
        return false;
    }
    if (supportsCopy(types, value.type, implicitCopy, reports, site)) return true;
    if (!reports.stopped()) {
        reports.report(Finding.difference(issueBODY04, site, syntax.span(access.site),
            "ImplicitlyCopyable", typeName(types.kind(value.type))));
    }
    return false;
}

// Only a direct origin needs the input's own storage. A carried origin refers to a loan inside it.
export function lasting(context: Context, rows: TypedRows, source: ExpressionId, reports: mut<Reports>): boolean {
    let pending = new IdList<TypedExpression>();
    let seen = new PairIndex();
    pending.append(source);
    while (pending.count() !== 0) {
        const id = pending.pop();
        if (seen.insert(id.position, 0, 0) !== null) continue;
        const value = rows.expressions.at(id);
        const site = context.bindings.syntax().span(value.node);
        if (!reports.admitWork(chargeAccess, 1, site)) return false;
        const form = value.meaning;
        if (is<Read | Building>(form)) continue;
        if (is<Present>(form)) {
            pending.append(form.source);
            continue;
        }
        if (is<Element>(form)) {
            pending.append(form.base);
            continue;
        }
        if (is<Projection>(form)) {
            pending.append(form.base);
            continue;
        }
        if (is<View>(form)) {
            pending.append(form.base);
            continue;
        }
        if (is<Choice>(form)) {
            const test = rows.known.test(rows.expressions, form.test);
            if (test === null || !test) pending.append(form.no);
            if (test === null || test) pending.append(form.yes);
            continue;
        }
        if (is<DirectCall>(form)) {
            const header = context.headers.at(form.target);
            if (!is<CallableHeader>(header)) throw new Error("Missing loan signature");
            const binding = context.headers.types().resultBinding(header.signature);
            if (!binding.access.value()) {
                if (!reports.admitWork(chargeAccess, binding.count(), site)) return false;
                for (let n = binding.count(); n > 0; n -= 1) {
                    const origin = binding.at(n - 1);
                    if (origin.carried) continue;
                    const input = origin.parameter;
                    const slot: uint32 = input === null ? 0 : header.receiver === null ? input : input + 1;
                    pending.append(rows.argument(form.first, slot));
                }
                continue;
            }
        }
        reports.report(Finding.plain(issueLOAN01, site, null));
        return false;
    }
    return true;
}

export class Grant implements ImplicitlyCopyable {
    readonly mode: PassingMode;
    readonly type: TypeId;
    readonly parameter: NodeId | null;

    constructor(mode: PassingMode, type: TypeId, parameter: NodeId | null) {
        this.mode = mode;
        this.type = type;
        this.parameter = parameter;
    }

    // An exclusive request for the entire wrapper can replace it even on a narrowed path.
    source(rows: TypedRows, id: ExpressionId): ExpressionId {
        const view = rows.expressions.at(id).meaning;
        if (this.mode.mutable() && is<View>(view) && rows.expressions.at(view.base).type.same(this.type)) return view.base;
        return id;
    }

    accepts(context: Context, rows: TypedRows, value: TypedExpression, reports: mut<Reports>): boolean {
        const choice = value.meaning;
        if (!is<Choice>(choice) || (this.parameter !== null && !this.mode.owned())) {
            return this.direct(context, rows, value, reports);
        }
        let alternatives = new IdList<TypedExpression>();
        alternatives.append(choice.no);
        alternatives.append(choice.yes);
        let valid = true;
        while (alternatives.count() !== 0) {
            const arm = rows.expressions.at(alternatives.pop());
            const next = arm.meaning;
            if (is<Choice>(next)) {
                alternatives.append(next.no);
                alternatives.append(next.yes);
            } else if (this.mode.owned() && is<Present>(next) && is<Choice>(rows.expressions.at(next.source).meaning)) {
                alternatives.append(next.source);
            } else if (!this.direct(context, rows, arm, reports)) {
                valid = false;
                if (reports.stopped() || this.parameter !== null || !this.mode.owned()) return false;
            }
        }
        return valid;
    }

    private direct(context: Context, rows: TypedRows, value: TypedExpression, reports: mut<Reports>): boolean {
        if (is<Faulty>(value.meaning)) return false;
        if (this.mode.owned()) return ownedValue(context, rows, value, reports);
        const syntax = context.bindings.syntax();
        const site = syntax.span(value.node);
        const access = rights(context, rows, value);
        const meaning = value.meaning;
        if (this.mode.mutable() && access.writable && (!value.type.same(this.type) || (is<View>(meaning) && !meaning.payload))) {
            const parameter = this.parameter;
            reports.report(Finding.plain(issueACCESS02, site, parameter === null ? null : syntax.span(parameter)));
            return false;
        }
        if (this.parameter === null) {
            if (this.mode.mutable() ? access.writable
                : is<Read | Projection | Element | Building | View | Present>(value.meaning) || !access.content.owned()) return true;
            reports.report(Finding.plain(issueLOAN01, site, null));
            return false;
        }
        if (this.mode.read()) return true;
        if (access.writable && value.type.same(this.type)) return true;
        const issue = access.writable ? issueACCESS02 : issueACCESS01;
        reports.report(Finding.plain(issue, site, syntax.span(this.parameter)));
        return false;
    }
}
