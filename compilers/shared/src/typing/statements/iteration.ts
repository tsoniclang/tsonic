import { implicitCopy, supportsCopy } from "../../types/relations/relations.js";
import { issueLOOP03 } from "../../diagnostics/codes.js";
import { Advice } from "../../diagnostics/detail.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { spelling } from "../../names/declarations/declaration.js";
import { hasParts } from "../../names/declarations/destructuring.js";
import { Error, is, type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { CallableHeader } from "../../signatures/types/publication.js";
import { Parameter } from "../../syntax/nodes/declaration.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { ForEach } from "../../syntax/nodes/statement.js";
import {
    kindSequence,
    kindString,
    kindChar,
    insideAt,
    kindArray,
    kindAsyncSequence,
    steps,
} from "../../types/domains/domains.js";
import { ownedPassing, readPassing, type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import { settled } from "../closures/callables.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, Faulty, type TypedExpression } from "../rows/expressions.js";
import { Destination, term } from "../places/findings.js";
import { cursorOf } from "../collections/cursor.js";
import { Local, type LocalId } from "../rows/locals.js";
import { Request } from "../choices/operands.js";
import { leaves } from "../branches/releases.js";
import { checkExpression } from "../expressions/spine.js";
import { CursorCalls, type Bound, Relaying } from "../rows/statements.js";
import { refuse, suspension } from "../resources/suspension.js";
import { Grant } from "../places/transfers.js";

// Whether the body can wait.
function waiting(context: Context): boolean {
    const modifier = suspension(context);
    return modifier !== null && modifier.waits();
}

// What a loop goes through, and the name of its item.
export class Visited implements ImplicitlyCopyable {
    readonly source: ExpressionId;
    readonly element: TypeId;
    readonly bound: Bound | null;
    private readonly item: NodeId;
    // The loop owns something whose release can fail.
    readonly holds: boolean;

    private constructor(source: ExpressionId, element: TypeId, bound: Bound | null, item: NodeId, holds: boolean) {
        this.source = source;
        this.element = element;
        this.bound = bound;
        this.item = item;
        this.holds = holds;
    }

    static check(
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        data: ForEach,
        reports: mut<Reports>,
    ): Visited | null {
        if (data.waits && !waiting(context)) {
            refuse(context, node, reports);
            return null;
        }
        const start = rows.expressions.count();
        const id = checkExpression(context, rows, new Request(data.source.of(node), null, false), reports);
        if (id === null) {
            return null;
        }
        const value: TypedExpression = rows.expressions.at(id);
        if (is<Faulty>(value.meaning)) {
            return null;
        }
        const types = context.headers.types();
        const kind = types.kind(value.type);
        const stepped = kind.same(data.waits ? kindAsyncSequence : kindSequence);
        const text = kind.same(kindString);
        const first = insideAt(kind);
        if (!stepped && data.waits) {
            const site = context.bindings.syntax().span(value.node);
            const actual = term(context, value.type);
            if (kind.same(kindSequence)) {
                const detail = new Advice(
                    issueLOOP03.diagnostic,
                    "AsyncSequence",
                    actual,
                    "Use a plain for loop with a synchronous sequence.",
                );
                reports.report(Finding.advised(detail, site, null));
            } else {
                reports.report(Finding.difference(issueLOOP03, site, null, "AsyncSequence", actual));
            }
            return null;
        }
        // The storage of a temporary lives as long as the loop.
        const grant = stepped ? Grant.binding(ownedPassing, value.type) : Grant.argument(readPassing, value.type, null);
        if (!grant.accepts(context, rows, id, reports)) {
            return null;
        }
        if (!stepped && !text && first === null) {
            const calls = cursorOf(context, rows, id, reports);
            if (calls === null) {
                return null;
            }
            const holds = leaves(context, rows, start, null);
            return new Visited(id, calls.item, calls, data.item.of(node), holds);
        }
        const bound = stepped ? null : kind.same(kindArray) ? types.argument(value.type, 1) : value.type;
        const element = text ? types.existingPrimitive(kindChar) : types.argument(value.type, 0);
        const holds = leaves(context, rows, start, null);
        return new Visited(id, element, bound, data.item.of(node), holds);
    }

    // Whether the body waits for each item.
    waits(context: Context, rows: TypedRows): boolean {
        const type = rows.expressions.at(this.source).type;
        return context.headers.types().kind(type).same(kindAsyncSequence);
    }

    // The pattern that takes the item apart, or null if the item has a name.
    pattern(context: Context): NodeId | null {
        const name = context.bindings.syntax().child(this.item, 0);
        return hasParts(context.bindings.syntax(), name) ? name : null;
    }

    // Each round has a new name.
    declare(context: Context, rows: mut<TypedRows>): LocalId {
        const syntax = context.bindings.syntax();
        const data = syntax.production(this.item);
        if (!is<Parameter>(data)) {
            throw new Error("Expected the name of an item");
        }
        const name = data.name.of(this.item);
        const bound = this.bound;
        // A character is a value of its own.
        const lent = is<CursorCalls>(bound)
            ? bound.lent
            : bound !== null && !context.headers.types().kind(bound).same(kindString);
        const content = lent ? readPassing : ownedPassing;
        const parts = hasParts(syntax, name);
        const text = parts ? null : spelling(syntax, name);
        const local = new Local(name, text, this.element, content, false);
        return parts ? rows.locals.hide(local) : rows.locals.declare(this.item, local);
    }
}

// The operand of `yield*` has the type of the sequence of the body. `annotation` is the written one. A body that waits also
// takes a sequence that does not.
export function relayed(
    context: mut<Context>,
    rows: mut<TypedRows>,
    source: NodeId,
    annotation: NodeId,
    reports: mut<Reports>,
): Relaying | null {
    const modifier = suspension(context);
    const header = context.headers.at(context.declaration);
    if (modifier === null || !modifier.yields() || !is<CallableHeader>(header)) {
        throw new Error("Expected a generator");
    }
    const own = context.headers.types().resultType(header.signature);
    const id = checkExpression(context, rows, new Request(source, modifier.waits() ? null : own, false), reports);
    if (id === null) {
        return null;
    }
    const value: TypedExpression = rows.expressions.at(id);
    const types = context.headers.types();
    const element = types.argument(own, 0);
    const other = steps(types.kind(value.type)) && types.argument(value.type, 0).same(element);
    const type = modifier.waits() && other ? value.type : own;
    if (
        is<Faulty>(value.meaning) ||
        !Grant.binding(ownedPassing, type).accepts(context, rows, id, reports) ||
        !Destination.value(type, annotation).fits(context, rows, value.node, value, reports) ||
        !settled(context, rows, id, reports)
    ) {
        return null;
    }
    const site = context.bindings.syntax().span(value.node);
    const copy = supportsCopy(context.headers.types(), context.declared(element), implicitCopy, reports, site);
    return reports.stopped() ? null : new Relaying(id, element, copy);
}
