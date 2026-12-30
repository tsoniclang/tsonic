import { issueCALL03, issueSHAPE01, issueSHAPE02, issueSIG03 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import {
    kindAbsence,
    kindBoolean,
    kindInterface,
    kindNever,
    kindRecord,
    kindVoid,
} from "../../types/domains/domains.js";
import { partition, partitionAbsence } from "../../types/relations/patterns.js";
import { Claim, Equal, Fields, type Partition, type TypeId } from "../../types/rows/type-rows.js";
import { resolve } from "../inputs/static.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, Faulty, Question, Tested } from "../rows/expressions.js";
import { Asked, conditionTest } from "../places/shared-fields.js";

export class Pattern implements ImplicitlyCopyable {
    readonly callee: NodeId;
    readonly annotation: NodeId;
    readonly type: TypeId;
    // Whether this tests a condition on the subject.
    readonly shape: boolean;

    constructor(callee: NodeId, annotation: NodeId, type: TypeId, shape: boolean) {
        this.shape = shape;
        this.callee = callee;
        this.annotation = annotation;
        this.type = type;
    }

    static select(
        context: mut<Context>,
        callee: NodeId,
        list: NodeId | null,
        shape: boolean,
        reports: mut<Reports>,
    ): Pattern | null {
        const syntax = context.bindings.syntax();
        const site = syntax.span(callee);
        const count: uint32 = list === null ? 0 : syntax.childCount(list);
        if (list === null || count !== 1) {
            reports.report(Finding.difference(issueSIG03, list === null ? site : syntax.span(list), site, 1, count));
            return null;
        }
        const annotation = syntax.child(list, 0);
        return Pattern.of(context, callee, annotation, shape, reports);
    }

    // The pattern that stands in the source as this type.
    static of(
        context: mut<Context>,
        callee: NodeId,
        annotation: NodeId,
        shape: boolean,
        reports: mut<Reports>,
    ): Pattern | null {
        if (!resolve(context, annotation, reports)) {
            return null;
        }
        const type = context.headers.typeAt(annotation);
        if (type === null) {
            throw new Error("Missing type of a pattern");
        }
        const pattern = context.bindings.syntax().span(annotation);
        if (shape) {
            const kind = context.headers.types().kind(type);
            if (kind.same(kindRecord)) {
                return new Pattern(callee, annotation, context.headers.editTypes().predicate(new Fields(type)), true);
            }
            if (kind.same(kindInterface)) {
                return new Pattern(callee, annotation, context.headers.editTypes().predicate(new Claim(type)), true);
            }
            if (!context.headers.types().condition(type) || is<Equal>(context.headers.types().at(type).shape)) {
                reports.report(Finding.plain(issueSHAPE02, pattern, null));
                return null;
            }
        } else if (!context.headers.requirePattern(type, pattern, reports)) {
            return null;
        }
        return new Pattern(callee, annotation, type, shape);
    }

    // The test for a condition.
    private fields(
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        id: ExpressionId,
        reports: mut<Reports>,
    ): ExpressionId | null {
        const shape = conditionTest(context, rows, id, new Asked(this.annotation, this.type), reports);
        if (shape === null) {
            return null;
        }
        const question = new Question(this.type, false, shape.test);
        const types = context.headers.types();
        const empty = types.existingPrimitive(kindNever);
        return rows.expression(
            node,
            types.existingPrimitive(kindBoolean),
            new Tested(id, shape.split, answer(shape.split, empty), question),
        );
    }

    // The test where an answer that is known is a mistake if it asks for fields. A `switch` has its own rule for this.
    apply(
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        id: ExpressionId,
        reports: mut<Reports>,
    ): ExpressionId | null {
        const test = this.test(context, rows, node, id, reports);
        if (test === null || !this.shape) {
            return test;
        }
        const meaning = rows.expressions.at(test).meaning;
        if (!is<Tested>(meaning) || meaning.known === null) {
            return test;
        }
        const site = context.bindings.syntax().span(this.annotation);
        reports.report(Finding.named(issueSHAPE01, site, meaning.known ? "Always" : "Never", null));
        return null;
    }

    test(
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        id: ExpressionId,
        reports: mut<Reports>,
    ): ExpressionId | null {
        const value = rows.expressions.at(id);
        if (is<Faulty>(value.meaning)) {
            return null;
        }
        const syntax = context.bindings.syntax();
        if (context.headers.types().kind(value.type).same(kindVoid)) {
            reports.report(
                Finding.difference(issueCALL03, syntax.span(value.node), syntax.span(this.callee), "Value", "Void"),
            );
            return null;
        }
        const site = syntax.span(this.annotation);
        if (this.shape) {
            return this.fields(context, rows, node, id, reports);
        }
        const split = partition(context.headers.editTypes(), value.type, this.type, reports, site);
        if (split === null) {
            return null;
        }
        const types = context.headers.types();
        const test = checked(id, split, this.type, types.existingPrimitive(kindNever));
        return rows.expression(node, types.existingPrimitive(kindBoolean), test);
    }
}

// Null if the program has to find out.
function answer(split: Partition, empty: TypeId): boolean | null {
    return split.matched.same(empty) ? false : split.remaining.same(empty) ? true : null;
}

function checked(id: ExpressionId, split: Partition, pattern: TypeId, empty: TypeId): Tested {
    return new Tested(id, split, answer(split, empty), new Question(pattern, false, null));
}

export function absenceTest(
    context: mut<Context>,
    rows: mut<TypedRows>,
    node: NodeId,
    operand: ExpressionId,
    reports: mut<Reports>,
): ExpressionId | null {
    const value = rows.expressions.at(operand);
    const site = context.bindings.syntax().span(node);
    const split = partitionAbsence(context.headers.editTypes(), value.type, reports, site);
    if (split === null) {
        return null;
    }
    const types = context.headers.types();
    const test = checked(operand, split, types.existingPrimitive(kindAbsence), types.existingPrimitive(kindNever));
    return rows.expression(node, types.existingPrimitive(kindBoolean), test);
}
