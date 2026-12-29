import type { Reports } from "../../diagnostics/reports.js";
import { is, type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { kindBoolean, kindNever, kindUnion, kindVoid } from "../../types/domains/domains.js";
import { partitionAbsence } from "../../types/relations/patterns.js";
import { Partition, type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import {
    Building,
    Element,
    type ExpressionId,
    Faulty,
    Present,
    Projection,
    Question,
    Read,
    Tested,
    View,
} from "../rows/expressions.js";
import { invalidOperand } from "../places/findings.js";
import { Request } from "./operands.js";
import { rights } from "../places/places.js";

// The value that stands for an absent one. `request` is for the whole expression.
export class Fallback implements ImplicitlyCopyable {
    readonly choice: Coalesce;
    readonly request: Request;

    constructor(choice: Coalesce, request: Request) {
        this.choice = choice;
        this.request = request;
    }
}

// The left value supplies the test and the first arm. The other arm has its own flow state.
export class Coalesce implements ImplicitlyCopyable {
    readonly test: ExpressionId;
    readonly present: ExpressionId;
    readonly fallback: Request;

    constructor(test: ExpressionId, present: ExpressionId, fallback: Request) {
        this.test = test;
        this.present = present;
        this.fallback = fallback;
    }
}

// Whether there is a value, and the types of both answers.
export class Presence implements ImplicitlyCopyable {
    readonly test: ExpressionId;
    readonly matched: TypeId;
    readonly known: boolean | null;

    constructor(test: ExpressionId, matched: TypeId, known: boolean | null) {
        this.test = test;
        this.matched = matched;
        this.known = known;
    }
}

export function presence(
    context: mut<Context>,
    rows: mut<TypedRows>,
    id: ExpressionId,
    reports: mut<Reports>,
): Presence | null {
    const source = rows.expressions.at(id);
    const form = source.meaning;
    if (is<Faulty>(form)) {
        return null;
    }
    if (context.headers.types().kind(source.type).same(kindVoid)) {
        return invalidOperand(context, source, "Value", null, reports);
    }
    const site = context.bindings.syntax().span(source.node);
    const parts = partitionAbsence(context.headers.editTypes(), source.type, reports, site);
    if (parts === null) {
        return null;
    }
    const types = context.headers.types();
    const matched = parts.remaining;
    const kind = types.kind(matched);
    const known = kind.same(kindNever) ? false : types.kind(parts.matched).same(kindNever) ? true : null;
    const split = new Partition(matched, parts.matched);
    const node = source.node;
    const test = rows.expression(
        node,
        types.existingPrimitive(kindBoolean),
        new Tested(id, split, known, new Question(parts.matched, true, null)),
    );
    return new Presence(test, matched, known);
}

export function coalesce(
    context: mut<Context>,
    rows: mut<TypedRows>,
    id: ExpressionId,
    request: Request,
    reports: mut<Reports>,
): Coalesce | null {
    const answer = presence(context, rows, id, reports);
    if (answer === null) {
        return null;
    }
    const known = answer.known;
    const matched = answer.matched;
    const source = rows.expressions.at(id);
    const form = source.meaning;
    const types = context.headers.types();
    const kind = types.kind(matched);
    const payload = known === null && !kind.same(kindUnion);
    const access = rights(context, rows, source);
    const temporary = access.content.owned() && !is<Read | Building | Element | Projection | View>(form);
    const expected = types.numbers(matched) !== null ? matched : request.expected;
    const node = source.node;
    const present = rows.expression(node, matched, new Present(id, payload, access, temporary));
    return new Coalesce(answer.test, present, request.arm(request.node, expected));
}
