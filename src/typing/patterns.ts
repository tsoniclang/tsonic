import { issueCALL03, issueSIG03 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import { kindAbsence, kindBoolean, kindNever, kindVoid } from "../types/domains.js";
import { partition, partitionAbsence } from "../types/patterns.js";
import type { Partition, TypeId } from "../types/type-rows.js";
import { resolve } from "./static.js";
import type { TypedRows } from "./body.js";
import type { Context } from "./context.js";
import { type ExpressionId, Faulty, Tested } from "./expressions.js";

export class Pattern implements ImplicitlyCopyable {
    readonly callee: NodeId;
    readonly annotation: NodeId;
    readonly type: TypeId;

    constructor(callee: NodeId, annotation: NodeId, type: TypeId) {
        this.callee = callee;
        this.annotation = annotation;
        this.type = type;
    }

    static select(context: mut<Context>, callee: NodeId, list: NodeId | null, reports: mut<Reports>): Pattern | null {
        const syntax = context.bindings.syntax();
        const site = syntax.span(callee);
        const count: uint32 = list === null ? 0 : syntax.childCount(list);
        if (list === null || count !== 1) {
            reports.report(Finding.difference(issueSIG03, list === null ? site : syntax.span(list), site, 1, count));
            return null;
        }
        const annotation = syntax.child(list, 0);
        return Pattern.of(context, callee, annotation, reports);
    }

    // The pattern that stands in the source as this type.
    static of(context: mut<Context>, callee: NodeId, annotation: NodeId, reports: mut<Reports>): Pattern | null {
        if (!resolve(context, annotation, reports)) return null;
        const type = context.headers.typeAt(annotation);
        if (type === null) throw new Error("Missing type of a pattern");
        const pattern = context.bindings.syntax().span(annotation);
        if (!context.headers.requirePattern(type, pattern, reports)) return null;
        return new Pattern(callee, annotation, type);
    }

    apply(context: mut<Context>, rows: mut<TypedRows>, node: NodeId, id: ExpressionId, reports: mut<Reports>): ExpressionId | null {
        const value = rows.expressions.at(id);
        if (is<Faulty>(value.meaning)) return null;
        const syntax = context.bindings.syntax();
        if (context.headers.types().kind(value.type).same(kindVoid)) {
            reports.report(Finding.difference(issueCALL03, syntax.span(value.node), syntax.span(this.callee), "Value", "Void"));
            return null;
        }
        const site = syntax.span(this.annotation);
        const split = partition(context.headers.editTypes(), value.type, this.type, reports, site);
        if (split === null) return null;
        const types = context.headers.types();
        const test = checked(id, split, this.type, types.existingPrimitive(kindNever));
        return rows.expression(node, types.existingPrimitive(kindBoolean), test);
    }
}

function checked(id: ExpressionId, split: Partition, pattern: TypeId, empty: TypeId): Tested {
    const known = split.matched.same(empty) ? false : split.remaining.same(empty) ? true : null;
    return new Tested(id, split, known, false, pattern);
}

export function absenceTest(context: mut<Context>, rows: mut<TypedRows>, node: NodeId, operand: ExpressionId,
    reports: mut<Reports>): ExpressionId | null {
    const value = rows.expressions.at(operand);
    const site = context.bindings.syntax().span(node);
    const split = partitionAbsence(context.headers.editTypes(), value.type, reports, site);
    if (split === null) return null;
    const types = context.headers.types();
    const test = checked(operand, split, types.existingPrimitive(kindAbsence), types.existingPrimitive(kindNever));
    return rows.expression(node, types.existingPrimitive(kindBoolean), test);
}
