import { IdList } from "../base/id-list.js";
import type { Body } from "../core/body.js";
import { Capture, ClosureBuild } from "../core/build.js";
import type { ClosureId } from "../core/key.js";
import { Origin, roleWritten } from "../core/origin.js";
import { ElementStep, type PlaceId } from "../core/place.js";
import type { SlotId } from "../core/slot.js";
import { Borrow, Move } from "../core/transfer.js";
import { Error, is, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List } from "../platform/list.js";
import type { Node, NodeId } from "../syntax/node.js";
import type { TypeId, TypeRow } from "../types/type-rows.js";
import type { TypedRows } from "../typing/body.js";
import { type ArrowValue, Element, type ExpressionId, Projection, Read, Transfer, type TypedExpression } from "../typing/expressions.js";
import { unsigned } from "./arrays.js";
import { Enclosed, type Frame, slotName } from "./frame.js";
import { named, projected, rootOf } from "./places.js";

// The arrows of a group, by the number of the closure.
export class Arrows {
    private nodes: IdList<Node>;
    private types: IdList<TypeRow>;

    constructor() {
        this.nodes = new IdList<Node>();
        this.types = new IdList<TypeRow>();
    }

    count(): uint32 { return this.nodes.count(); }

    add(this: mut<Arrows>, node: NodeId, type: TypeId): void {
        this.nodes.append(node);
        this.types.append(type);
    }

    // The same in the order of the nodes. A contextual arrow can be typed after a later argument.
    insert(this: mut<Arrows>, node: NodeId, type: TypeId): void {
        this.add(node, type);
        for (let at = this.nodes.count() - 1; at > 0 && this.nodes.at(at - 1).position > node.position; at -= 1) {
            const later = this.nodes.at(at - 1);
            const other = this.types.at(at - 1);
            this.nodes.replace(at, later);
            this.types.replace(at, other);
            this.nodes.replace(at - 1, node);
            this.types.replace(at - 1, type);
        }
    }

    append(this: mut<Arrows>, other: Arrows): void {
        for (let i: uint32 = 0; i < other.nodes.count(); i += 1) this.add(other.nodes.at(i), other.types.at(i));
    }

    node(closure: ClosureId): NodeId { return this.nodes.at(closure.position); }
    type(closure: ClosureId): TypeId { return this.types.at(closure.position); }
}

// The body of a function, and those of all arrows inside in the order of their nodes.
export class Lowered {
    readonly arrows: Arrows;
    bodies: List<Body>;

    constructor(arrows: owned<Arrows>, bodies: owned<List<Body>>) {
        this.arrows = move(arrows);
        this.bodies = move(bodies);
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
