import { IdList } from "../base/id-list.js";
import type { Body } from "../core/body.js";
import { Capture, ClosureBuild } from "../core/build.js";
import { Origin, roleWritten } from "../core/origin.js";
import { ElementStep, type PlaceId } from "../core/place.js";
import type { SlotId } from "../core/slot.js";
import { Borrow, Move } from "../core/transfer.js";
import { Error, is, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List } from "../platform/list.js";
import type { NodeId } from "../syntax/node.js";
import type { TypeId } from "../types/type-rows.js";
import type { TypedRows } from "../typing/body.js";
import { type ArrowValue, Element, type ExpressionId, Projection, Read, Transfer, type TypedExpression } from "../typing/expressions.js";
import { unsigned } from "./arrays.js";
import { Enclosed, type Frame, slotName } from "./frame.js";
import { named, projected, rootOf } from "./places.js";

export class LoweredClosure {
    readonly arrow: NodeId;
    readonly type: TypeId;
    readonly body: Body;

    constructor(arrow: NodeId, type: TypeId, body: owned<Body>) {
        this.arrow = arrow;
        this.type = type;
        this.body = move(body);
    }
}

// The body of a function and those of all arrows inside, in the order of their nodes.
export class Lowered {
    body: Body;
    closures: List<LoweredClosure>;

    constructor(body: owned<Body>, closures: owned<List<LoweredClosure>>) {
        this.body = move(body);
        this.closures = move(closures);
    }
}

function base(rows: TypedRows, id: ExpressionId): ExpressionId | null {
    const form = rows.expressions.at(id).meaning;
    if (is<Projection>(form)) return form.base;
    if (is<Element>(form)) return form.base;
    return is<Transfer>(form) ? form.operand : null;
}

// What the body of the arrow gets, in the order of the captures. `rows` belongs to the body around it.
export function enclosed(rows: TypedRows, arrow: ArrowValue): List<Enclosed> {
    let result = createList<Enclosed>();
    for (let i: uint32 = 0; i < arrow.count; i += 1) {
        const capture = rows.captured(arrow, i);
        let root = capture.source;
        while (true) {
            const next = base(rows, root);
            if (next === null) break;
            root = next;
        }
        const name = rows.expressions.at(root).meaning;
        if (!is<Read>(name)) throw new Error("Expected the name of a captured place");
        const type = rows.expressions.at(capture.source).type;
        appendRow(result, new Enclosed(type, capture.access, slotName(rows.locals.at(name.local)), capture.region));
    }
    return move(result);
}

// Every index in a captured place is known.
function captured(frame: mut<Frame>, rows: TypedRows, leaf: ExpressionId): PlaceId {
    const root = rootOf(frame, rows, leaf);
    let current = leaf;
    while (!current.same(root)) {
        const row = rows.expressions.at(current);
        const form = row.meaning;
        if (is<Element>(form)) {
            const known = form.known;
            if (known === null) throw new Error("Unknown index in a captured place");
            const index = unsigned(frame, known);
            const step = frame.builder.rows.steps.add(new ElementStep(index, row.type));
            frame.remember(current, step);
        }
        const next = base(rows, current);
        if (next === null) throw new Error("Expected a captured place");
        current = next;
    }
    const slot = named(frame, rows, root);
    if (slot === null) throw new Error("Expected storage of a captured place");
    return projected(frame, rows, leaf, slot, false);
}

// A finding about a loan is at the arrow, one about a taken place at its first use.
export function close(frame: mut<Frame>, rows: TypedRows, row: TypedExpression, arrow: ArrowValue): SlotId {
    let captures = new IdList<Capture>();
    for (let i: uint32 = 0; i < arrow.count; i += 1) {
        const capture = rows.captured(arrow, i);
        const source = rows.expressions.at(capture.source);
        const form = source.meaning;
        const place = captured(frame, rows, is<Transfer>(form) ? form.operand : capture.source);
        const scope = frame.scope();
        const value = frame.builder.loan(source.type, capture.access, scope);
        if (arrow.moving) frame.emit(new Origin(source.node, roleWritten), new Move(value, place));
        else frame.emit(new Origin(arrow.arrow, roleWritten), new Borrow(value, place, capture.access));
        captures.append(frame.builder.rows.captures.add(new Capture(value, place)));
    }
    const run = frame.builder.rows.pool.run(captures);
    const result = frame.temporary(row.type);
    const body = frame.closure(arrow.arrow);
    frame.emit(new Origin(row.node, roleWritten), new ClosureBuild(result, body, run));
    return result;
}
