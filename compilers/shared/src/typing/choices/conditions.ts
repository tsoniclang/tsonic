import { domainUInt32 } from "../../names/declarations/standard.js";
import { ClassHeader } from "../../signatures/types/publication.js";
import { issueBODY03 } from "../../diagnostics/codes.js";
import { Advice } from "../../diagnostics/detail.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Error, is, type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { Binary, Conditional } from "../../syntax/nodes/expression.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Part } from "../../syntax/nodes/parts.js";
import {
    kindVariable,
    kindChar,
    kindArray,
    kindBoolean,
    kindNever,
    kindString,
    kindUnion,
    kindVoid,
    numeric,
} from "../../types/domains/domains.js";
import {
    compareExternal,
    compareIdentity,
    compareText,
    compareTruth,
    type CompareSubject,
    type PlainSubject,
} from "../../types/domains/operators.js";
import { accepts, joinAbsence } from "../../types/relations/relations.js";
import { ClassType, ownedPassing, type TypeId } from "../../types/rows/type-rows.js";
import type { Context } from "../context/context.js";
import type { TypedRows } from "../rows/body.js";
import { type ExpressionId, Faulty, type TypedExpression, Undecided } from "../rows/expressions.js";
import { invalidOperand, term } from "../places/findings.js";
import { common } from "../inference/alternatives.js";
import { shown } from "../inference/interfaces.js";
import { Grant } from "../places/transfers.js";

const sizes =
    "The size is a part of the type of an array. Lists have one type for every size, as in const a: int32[] = [1, 2];";

export function condition(context: Context, operand: TypedExpression, reports: mut<Reports>): boolean {
    if (is<Faulty>(operand.meaning)) {
        return false;
    }
    const kind = context.headers.types().kind(operand.type);
    if (kind.same(kindBoolean) || kind.same(kindNever)) {
        return true;
    }
    invalidOperand(
        context,
        operand,
        term(context, context.headers.types().existingPrimitive(kindBoolean)),
        null,
        reports,
    );
    return false;
}

// The two arms as the choice holds them.
export class Join implements ImplicitlyCopyable {
    // Null if the parameter decides.
    readonly type: TypeId | null;
    readonly yes: ExpressionId;
    readonly no: ExpressionId;

    constructor(type: TypeId | null, yes: ExpressionId, no: ExpressionId) {
        this.type = type;
        this.yes = yes;
        this.no = no;
    }
}

export class ChoiceSite implements ImplicitlyCopyable {
    private readonly node: NodeId;
    private readonly expected: TypeId | null;
    private readonly waits: boolean;

    constructor(node: NodeId, expected: TypeId | null, waits: boolean) {
        this.node = node;
        this.expected = expected;
        this.waits = waits;
    }

    // The typed operands omit grouping. A diagnostic names the full written expression on each side.
    private mismatch(context: Context, left: TypeId, right: TypeId, reports: mut<Reports>): null {
        const syntax = context.bindings.syntax();
        const data = syntax.production(this.node);
        let first = this.node;
        let second = this.node;
        if (is<Binary>(data)) {
            first = data.left.of(this.node);
            second = data.right.of(this.node);
        } else if (is<Conditional>(data)) {
            first = data.consequent.of(this.node);
            second = data.alternative.of(this.node);
        } else if (is<Part>(data) && data.other !== null) {
            first = (data.field ?? data.target).of(this.node);
            second = data.other.of(this.node);
        } else {
            throw new Error("Expected a choice");
        }
        const types = context.headers.types();
        const wanted = term(context, left);
        const given = term(context, right);
        const sized =
            types.kind(left).same(kindArray) &&
            types.kind(right).same(kindArray) &&
            types.argument(left, 0).same(types.argument(right, 0));
        reports.report(
            sized
                ? Finding.advised(
                      new Advice(issueBODY03.diagnostic, wanted, given, sizes),
                      syntax.span(second),
                      syntax.span(first),
                  )
                : Finding.difference(issueBODY03, syntax.span(second), syntax.span(first), wanted, given),
        );
        return null;
    }

    // The type of the choice if one type includes the other, or if they differ only in absence.
    private joined(context: mut<Context>, first: TypeId, second: TypeId, reports: mut<Reports>): TypeId | null {
        const site = context.bindings.syntax().span(this.node);
        const types = context.headers.types();
        if (accepts(types, first, second, reports, site)) {
            return first;
        }
        if (reports.stopped()) {
            return null;
        }
        if (accepts(types, second, first, reports, site)) {
            return second;
        }
        if (reports.stopped()) {
            return null;
        }
        const expected = this.expected;
        if (
            expected !== null &&
            types.kind(expected).same(kindUnion) &&
            accepts(types, expected, first, reports, site) &&
            accepts(types, expected, second, reports, site)
        ) {
            return expected;
        }
        return reports.stopped() ? null : joinAbsence(context.headers.editTypes(), first, second, reports, site);
    }

    // Each arm by itself becomes an interface value. Null if this destination does not take both.
    private converted(
        context: mut<Context>,
        rows: mut<TypedRows>,
        to: TypeId,
        arms: Join,
        reports: mut<Reports>,
    ): Join | null {
        const site = context.bindings.syntax().span(this.node);
        const grant = Grant.binding(ownedPassing, to);
        const yes = shown(context, rows, grant, arms.yes, reports);
        const no = shown(context, rows, grant, arms.no, reports);
        if (yes.same(arms.yes) && no.same(arms.no)) {
            return null;
        }
        const first = rows.expressions.at(yes).type;
        const second = rows.expressions.at(no).type;
        const types = context.headers.types();
        if (!accepts(types, to, first, reports, site) || !accepts(types, to, second, reports, site)) {
            return null;
        }
        const type = common(types, first, second, reports, site) ?? to;
        return reports.stopped() ? null : new Join(type, yes, no);
    }

    join(
        context: mut<Context>,
        rows: mut<TypedRows>,
        yes: ExpressionId,
        no: ExpressionId,
        reports: mut<Reports>,
    ): Join | null {
        const first: TypedExpression = rows.expressions.at(yes);
        const second: TypedExpression = rows.expressions.at(no);
        if (is<Faulty>(first.meaning) || is<Faulty>(second.meaning)) {
            return null;
        }
        const arms = new Join(first.type, yes, no);
        if (is<Undecided>(first.meaning) || is<Undecided>(second.meaning)) {
            return new Join(null, yes, no);
        }
        if (first.type.same(second.type)) {
            return arms;
        }
        const expected = this.expected;
        const result = expected === null ? null : this.converted(context, rows, expected, arms, reports);
        if (result !== null || reports.stopped()) {
            return result;
        }
        const type = this.joined(context, first.type, second.type, reports);
        if (reports.stopped()) {
            return null;
        }
        if (type !== null || this.waits) {
            return new Join(type, yes, no);
        }
        return this.mismatch(context, first.type, second.type, reports);
    }
}

// Handle identity and native value equality require different operations.
function classComparison(context: Context, type: TypeId): PlainSubject | null {
    const types = context.headers.types();
    const shape = types.at(type).shape;
    if (!is<ClassType>(shape)) {
        return null;
    }
    const header = context.headers.at(shape.declaration);
    if (!is<ClassHeader>(header)) {
        return null;
    }
    if (header.compares()) {
        return compareIdentity;
    }
    const rule = header.rule;
    return rule !== null && rule.equality && !types.open(type) ? compareExternal : null;
}

// A type parameter whose bound has only numeric types is its own subject.
export function equality(
    context: mut<Context>,
    left: TypedExpression,
    right: TypedExpression,
    reports: mut<Reports>,
): CompareSubject | TypeId | null {
    const types = context.headers.types();
    const first = types.kind(left.type);
    const second = types.kind(right.type);
    if (first.same(kindVoid)) {
        return invalidOperand(context, left, "Scalar", null, reports);
    }
    if (second.same(kindVoid)) {
        return invalidOperand(context, right, "Scalar", null, reports);
    }
    const type = first.same(kindNever) ? right.type : left.type;
    const subject = types.kind(types.representation(type));
    const domain = numeric(subject);
    const comparison = classComparison(context, type);
    let open = subject.open() && context.finite(type, false);
    if (!open && subject.same(kindVariable)) {
        const projected = context.headers.editTypes().baseOf(type);
        open = context.finite(projected, false);
    }
    if (subject.same(kindChar) && left.type.same(right.type)) {
        return domainUInt32;
    }
    if (
        comparison === null &&
        !open &&
        domain === null &&
        !subject.same(kindBoolean) &&
        !subject.same(kindString) &&
        !subject.same(kindNever)
    ) {
        return invalidOperand(context, left, "Scalar", null, reports);
    }
    if (!first.same(kindNever) && !second.same(kindNever) && !left.type.same(right.type)) {
        return invalidOperand(context, right, term(context, left.type), left.node, reports);
    }
    if (domain !== null) {
        return domain;
    }
    if (open) {
        return type;
    }
    if (comparison !== null) {
        return comparison;
    }
    return subject.same(kindString) ? compareText : compareTruth;
}
