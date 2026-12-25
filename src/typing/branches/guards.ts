import { issueLOCK01 } from "../../diagnostics/codes.js";
import { ungroup } from "../../names/modules/resolution.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { spelling } from "../../names/declarations/declaration.js";
import { is, type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Local as Binding } from "../../syntax/nodes/statement.js";
import { kindGuard } from "../../types/domains/domains.js";
import { ownedPassing } from "../../types/rows/type-rows.js";
import { builtLock } from "../../types/builtins/operations.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, Faulty, Read, ResourceCall, type TypedExpression } from "../rows/expressions.js";
import { faulty } from "../places/findings.js";
import { Local } from "../rows/locals.js";
import { Declaration } from "../rows/statements.js";

// The name of a guard is only good for reading a member of it, in the body that holds the lock. `base` is the receiver
// of the member that is being read.
export function guardName(context: Context, rows: mut<TypedRows>, id: ExpressionId, base: NodeId | null,
    reports: mut<Reports>): ExpressionId {
    const value: TypedExpression = rows.expressions.at(id);
    const form = value.meaning;
    if (!is<Read>(form) || !context.headers.types().kind(value.type).same(kindGuard)) return id;
    if (base !== null && base.same(value.node) && rows.locals.outside(form.local) === null) return id;
    const syntax = context.bindings.syntax();
    reports.report(Finding.plain(issueLOCK01, syntax.span(value.node), syntax.span(rows.locals.at(form.local).site)));
    return faulty(context, rows, value.node);
}

export function misplacedLock(context: Context, call: NodeId, reports: mut<Reports>): void {
    reports.report(Finding.plain(issueLOCK01, context.bindings.syntax().span(call), null));
}

// `using name = mutex.lock();`
export class GuardSite implements ImplicitlyCopyable {
    private readonly node: NodeId;
    private readonly data: Binding;

    constructor(node: NodeId, data: Binding) {
        this.node = node;
        this.data = data;
    }

    // `id` is the initializer.
    declare(context: Context, rows: mut<TypedRows>, id: ExpressionId, reports: mut<Reports>): Declaration | null {
        const value: TypedExpression = rows.expressions.at(id);
        const form = value.meaning;
        if (is<Faulty>(form)) return null;
        const syntax = context.bindings.syntax();
        const source = ungroup(syntax, this.data.value.of(this.node));
        if (!is<ResourceCall>(form) || !form.operation.same(builtLock)) {
            reports.report(Finding.plain(issueLOCK01, syntax.span(source), syntax.span(this.node)));
            return null;
        }
        const name = this.data.name.of(this.node);
        const local = rows.locals.declare(this.node, new Local(name, spelling(syntax, name), value.type, ownedPassing, false));
        return new Declaration(local, id);
    }
}
