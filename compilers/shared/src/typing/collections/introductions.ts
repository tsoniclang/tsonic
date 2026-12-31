import { type ImplicitlyCopyable, is, type mut } from "../../platform/core.js";
import type { Reports } from "../../diagnostics/reports.js";
import { issueLOCAL03 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import { spelling } from "../../names/declarations/declaration.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { kindVoid } from "../../types/domains/domains.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import { declareFunction, settled } from "../closures/callables.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, Faulty } from "../rows/expressions.js";
import { Local } from "../rows/locals.js";
import { Declaration } from "../rows/statements.js";
import { recall, remember } from "../inputs/static.js";
import { Grant, lasting } from "../places/transfers.js";

// Whether the value is one that a name can have.
export function present(
    context: Context,
    rows: TypedRows,
    value: ExpressionId,
    name: NodeId,
    reports: mut<Reports>,
): boolean {
    const row = rows.expressions.at(value);
    if (is<Faulty>(row.meaning)) {
        return false;
    }
    if (!context.headers.types().kind(row.type).same(kindVoid)) {
        return true;
    }
    const syntax = context.bindings.syntax();
    reports.report(Finding.plain(issueLOCAL03, syntax.span(row.node), syntax.span(name)));
    return false;
}

// A new name of a body. `site` is the node that a use of the name leads to.
export class NewName implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly name: NodeId;
    readonly type: TypeId;
    readonly mode: PassingMode;
    // Whether the program can write to it again.
    readonly mutable: boolean;

    constructor(site: NodeId, name: NodeId, type: TypeId, mode: PassingMode, mutable: boolean) {
        this.site = site;
        this.name = name;
        this.type = type;
        this.mode = mode;
        this.mutable = mutable;
    }

    // Gives the name its first value. Null after a finding.
    bind(
        context: mut<Context>,
        rows: mut<TypedRows>,
        expression: ExpressionId,
        reports: mut<Reports>,
    ): Declaration | null {
        const grant = Grant.binding(this.mode, this.type);
        const input = grant.source(rows, expression);
        const value = rows.expressions.at(expression);
        if (!grant.accepts(context, rows, input, reports)) {
            return null;
        }
        if (!this.mode.owned() && !lasting(context, rows, input, reports)) {
            return null;
        }
        const holds = this.mutable && this.mode.owned() && this.type.same(value.type);
        if (!holds && !this.mode.mutable() && !settled(context, rows, input, reports)) {
            return null;
        }
        const site = context.bindings.syntax().span(value.node);
        if (this.mode.mutable()) {
            context.flow.exclusive(context.headers.types(), rows, input, site, reports);
        }
        const local = new Local(
            this.name,
            spelling(context.bindings.syntax(), this.name),
            this.type,
            this.mode,
            this.mutable,
        );
        const id = rows.locals.declare(this.site, local);
        if (this.mutable) {
            declareFunction(context, rows, id, expression);
        } else {
            rows.known.bind(id, expression);
            if (this.mode.owned()) {
                recall(context, rows, this.site, expression);
            }
            if (this.mode.owned()) {
                remember(context, rows, id, this.site, expression);
            }
        }
        return new Declaration(id, input, null);
    }
}
