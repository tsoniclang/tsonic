import { IdList } from "../../base/identity/list.js";
import { ungroup } from "../../names/modules/resolution.js";
import { issuePATTERN01 } from "../../diagnostics/codes.js";
import type { DiagnosticCode } from "../../diagnostics/detail.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List } from "../../platform/list.js";
import { ArrayLiteral } from "../../syntax/nodes/expression.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Part, Parts, RestPart } from "../../syntax/nodes/parts.js";
import { implicitCopy, supportsCopy } from "../../types/relations/relations.js";
import { ownedPassing, readPassing, type TypeId } from "../../types/rows/type-rows.js";
import { Probe } from "../context/attempt.js";
import type { TypedRows } from "../rows/body.js";
import { declareFunction, isFunction, noteFunction, settled } from "../closures/callables.js";
import type { Context } from "../context/context.js";
import { fail } from "../branches/exits.js";
import { type ExpressionId, Faulty, Read, Transfer, type TypedExpression, View } from "../rows/expressions.js";
import { present } from "../collections/introductions.js";
import { Local, type LocalId } from "../rows/locals.js";
import { Request } from "../choices/operands.js";
import { lends } from "../places/pattern-sources.js";
import { holds, leaves } from "../branches/releases.js";
import { checkExpression } from "../expressions/spine.js";
import { type Action, Declaration, Evaluation, installed, type TypedStatement } from "../rows/statements.js";
import { Grant, lasting } from "../places/transfers.js";
import { spreads } from "../collections/spread.js";

export function partsAt(context: Context, pattern: NodeId): Parts {
    const data = context.bindings.syntax().production(pattern);
    if (!is<Parts>(data)) {
        throw new Error("Expected a pattern");
    }
    return data;
}

export function itemAt(context: Context, pattern: NodeId, position: uint32): NodeId {
    return context.bindings.syntax().child(pattern, partsAt(context, pattern).items.first + position);
}

// The value of a local without a name goes on to its owner.
export function taken(rows: mut<TypedRows>, node: NodeId, local: LocalId): ExpressionId {
    const type = rows.locals.at(local).type;
    const place = rows.expression(node, type, new Read(local));
    if (!rows.locals.at(local).content.owned()) {
        return place;
    }
    return rows.expression(node, type, new Transfer(place, true));
}

// What takes the parts.
export class Taker implements ImplicitlyCopyable {
    // Whether it can change what it gets.
    readonly mutable: boolean;
    // Whether each part needs an owner of its own. Otherwise a name can have a loan.
    readonly owning: boolean;
    // Whether the parts go to places that exist, and not to new names.
    readonly writes: boolean;

    constructor(mutable: boolean, owning: boolean, writes: boolean) {
        this.mutable = mutable;
        this.owning = owning;
        this.writes = writes;
    }
}

export const constantNames = new Taker(false, false, false);
export const variableNames = new Taker(true, true, false);
export const moduleNames = new Taker(false, true, false);
export const writtenPlaces = new Taker(true, true, true);

// A value that is kept until the values after it are there, and the name, the pattern or the place for it.
export class Facing implements ImplicitlyCopyable {
    readonly target: NodeId;
    readonly value: ExpressionId;

    constructor(target: NodeId, value: ExpressionId) {
        this.target = target;
        this.value = value;
    }
}

// The type of the place, which its value has to fit. The place itself is evaluated after all values.
function destined(context: mut<Context>, rows: mut<TypedRows>, target: NodeId, reports: mut<Reports>): TypeId | null {
    const probe = new Probe(context, rows, reports);
    const checked = checkExpression(context, rows, new Request(target, null, false), reports);
    let type: TypeId | null = null;
    if (checked !== null) {
        const row = rows.expressions.at(checked);
        const form = row.meaning;
        if (!is<Faulty>(form)) {
            type = is<View>(form) ? rows.expressions.at(form.base).type : row.type;
        }
    }
    return probe.discard(context, rows, reports) ? type : null;
}

// The statements of one pattern, and the values that are kept between them.
export class Steps {
    statements: IdList<TypedStatement>;
    facings: List<Facing>;
    readonly taker: Taker;
    // The first expression of the next statement.
    private first: uint32;
    sound: boolean;

    constructor(rows: TypedRows, taker: Taker) {
        this.statements = new IdList<TypedStatement>();
        this.facings = createList<Facing>();
        this.taker = taker;
        this.first = rows.expressions.count();
        this.sound = true;
    }

    refuse(this: mut<Steps>, context: Context, code: DiagnosticCode, node: NodeId, reports: mut<Reports>): void {
        this.sound = false;
        reports.report(Finding.plain(code, context.bindings.syntax().span(node), null));
    }

    add(
        this: mut<Steps>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        action: Action,
        reports: mut<Reports>,
    ): void {
        const id = rows.statement(node, action);
        const root = installed(action);
        const kept = is<Evaluation>(action) ? null : root;
        const site = context.bindings.syntax().span(node);
        const temporary = root !== null && leaves(context, rows, this.first, kept);
        if (temporary) {
            rows.leak(id);
        }
        if (temporary || rows.renews(id)) {
            fail(context, site, reports);
        }
        this.first = rows.expressions.count();
        this.statements.append(id);
        if (!holds(context, rows, action)) {
            return;
        }
        rows.hold(id);
        // What a name holds belongs to the block around the pattern.
        if (!is<Declaration>(action) || rows.locals.at(action.local).name === null) {
            context.exits.hold();
        }
    }

    // The value of the expression in a local without a name, so that it is evaluated once.
    hold(
        this: mut<Steps>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        id: ExpressionId,
        reports: mut<Reports>,
    ): ExpressionId | null {
        const row: TypedExpression = rows.expressions.at(id);
        const grant = Grant.binding(readPassing, row.type);
        if (!grant.accepts(context, rows, id, reports) || !lasting(context, rows, id, reports)) {
            return null;
        }
        const local = rows.locals.hide(new Local(row.node, null, row.type, readPassing, false));
        rows.known.bind(local, id);
        this.add(context, rows, row.node, new Declaration(local, id, null), reports);
        return rows.expression(row.node, row.type, new Read(local));
    }

    // `[a, b] = [1, "ok"]`: each element belongs to one position, and there is no array. All of them are evaluated and kept
    // before the first name has its value.
    opposite(
        this: mut<Steps>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        pattern: NodeId,
        source: NodeId,
        reports: mut<Reports>,
    ): boolean {
        const syntax = context.bindings.syntax();
        const list = ungroup(syntax, source);
        const literal = syntax.production(list);
        const data = partsAt(context, pattern);
        if (!is<ArrayLiteral>(literal) || data.named || spreads(syntax, list, literal)) {
            return false;
        }
        for (let position: uint32 = 0; position < data.items.count; position += 1) {
            const item = syntax.production(itemAt(context, pattern, position));
            if (is<RestPart>(item) || (is<Part>(item) && item.other !== null)) {
                return false;
            }
        }
        if (data.items.count !== literal.elements.count) {
            this.sound = false;
            reports.report(
                Finding.difference(
                    issuePATTERN01,
                    syntax.span(pattern),
                    syntax.span(list),
                    data.items.count,
                    literal.elements.count,
                ),
            );
            return true;
        }
        for (let position: uint32 = 0; position < data.items.count && !reports.stopped(); position += 1) {
            const node = itemAt(context, pattern, position);
            const item = context.bindings.syntax().production(node);
            const value = context.bindings.syntax().child(list, literal.elements.first + position);
            const target = is<Part>(item) ? item.target.of(node) : null;
            if (target === null) {
                this.dropped(context, rows, value, reports);
            } else if (
                !is<Parts>(context.bindings.syntax().production(target)) ||
                !this.opposite(context, rows, target, value, reports)
            ) {
                this.keep(context, rows, target, value, reports);
            }
        }
        return true;
    }

    // A value without a name is evaluated and released.
    private dropped(
        this: mut<Steps>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        value: NodeId,
        reports: mut<Reports>,
    ): void {
        const id = checkExpression(context, rows, new Request(value, null, false), reports);
        if (id === null || is<Faulty>(rows.expressions.at(id).meaning)) {
            this.sound = false;
        } else {
            this.add(context, rows, value, new Evaluation(id), reports);
        }
    }

    // A name that gets a copy gets it from the value at this time. Otherwise a place is lent.
    private keep(
        this: mut<Steps>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        target: NodeId,
        value: NodeId,
        reports: mut<Reports>,
    ): void {
        const nested = is<Parts>(context.bindings.syntax().production(target));
        const expected = this.taker.writes && !nested ? destined(context, rows, target, reports) : null;
        const id = checkExpression(context, rows, new Request(value, expected, false), reports);
        if (id === null || !present(context, rows, id, target, reports)) {
            this.sound = false;
            return;
        }
        const site = context.bindings.syntax().span(value);
        const row: TypedExpression = rows.expressions.at(id);
        const single = this.taker.writes && !nested;
        const copied =
            !nested &&
            !single &&
            supportsCopy(
                context.headers.types(),
                context.flow.observed(context.headers.types(), rows, id, context.scope),
                implicitCopy,
                reports,
                site,
            );
        if (reports.stopped()) {
            return;
        }
        const kept =
            lends(context, rows, id) && !copied && !single
                ? this.lend(context, rows, id, reports)
                : this.store(context, rows, id, copied, reports);
        if (kept === null) {
            this.sound = false;
        } else {
            appendRow(this.facings, new Facing(target, kept));
        }
    }

    private lend(
        this: mut<Steps>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        id: ExpressionId,
        reports: mut<Reports>,
    ): ExpressionId | null {
        return settled(context, rows, id, reports) ? this.hold(context, rows, id, reports) : null;
    }

    // The value in a local without a name, for one owner.
    store(
        this: mut<Steps>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        id: ExpressionId,
        copied: boolean,
        reports: mut<Reports>,
    ): ExpressionId | null {
        const row: TypedExpression = rows.expressions.at(id);
        const grant = Grant.binding(ownedPassing, row.type);
        if (!grant.accepts(context, rows, id, reports)) {
            return null;
        }
        // Only a name of `let` or a place can get a function that changes what it captured.
        const free = this.taker.mutable && isFunction(context, row.type);
        if (!free && !settled(context, rows, id, reports)) {
            return null;
        }
        const local = rows.locals.hide(new Local(row.node, null, row.type, ownedPassing, free));
        if (free) {
            declareFunction(context, rows, local, id);
        } else {
            rows.known.bind(local, id);
        }
        this.add(context, rows, row.node, new Declaration(local, id, null), reports);
        const read = rows.expression(row.node, row.type, new Read(local));
        const place = noteFunction(context, rows, read);
        if (copied) {
            return place;
        }
        const given = rows.expression(row.node, row.type, new Transfer(place, true));
        if (rows.changes(place)) {
            rows.change(given);
        }
        return given;
    }
}
