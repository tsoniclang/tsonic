import { IdList } from "../base/id-list.js";
import { issueACCESS01, issueACCESS02, issueBODY04, issueCAP04, issueFINISH03, issueLOAN01, issueMOVE01 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { is, type ImplicitlyCopyable, type mut } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import { explicitCopy, implicitCopy, supportsCopy } from "../types/relations.js";
import { typeName } from "../types/type-names.js";
import type { PassingMode, TypeId } from "../types/type-rows.js";
import type { TypedRows } from "./body.js";
import type { Context } from "./context.js";
import { Building, Choice, DirectCall, type ExpressionId, Faulty, Projection, Read, Transfer, type TypedExpression } from "./expressions.js";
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
    if (access.content.owned() && !is<Read | Building | Projection>(form)) return true;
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

export class Grant implements ImplicitlyCopyable {
    readonly mode: PassingMode;
    readonly type: TypeId;
    readonly parameter: NodeId | null;

    constructor(mode: PassingMode, type: TypeId, parameter: NodeId | null) {
        this.mode = mode;
        this.type = type;
        this.parameter = parameter;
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
        if (this.parameter === null) {
            if (this.mode.mutable() ? access.writable
                : is<Read | Projection | Building>(value.meaning) || !access.content.owned()) return true;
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
