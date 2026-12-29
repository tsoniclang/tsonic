import { Read as BindingRead } from "../../core/bodies/expressions.js";
import { Id } from "../../base/identity/id.js";
import { Slot } from "../../core/storage/slot.js";
import { Acquire as AcquirePhase, Complete as CompletePhase } from "../../core/bodies/structure.js";
import { transfer } from "../places/transfers.js";
import { IdList } from "../../base/identity/list.js";
import { Capture, ClosureBuild } from "../../core/operations/build.js";
import type { ClosureId } from "../../core/storage/key.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import { ElementStep, type PlaceId } from "../../core/storage/place.js";
import type { SlotId } from "../../core/storage/slot.js";
import { Borrow } from "../../core/operations/transfer.js";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, exchangeRow, type List, rowAt, rowCount } from "../../platform/list.js";
import type { FunctionModifier } from "../../syntax/tokens/modifier.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import {
    type ArrowValue,
    Element,
    type ExpressionId,
    Projection,
    Read,
    Transfer,
} from "../../typing/rows/expressions.js";
import { unsigned } from "./arrays.js";
import { Enclosed, type Frame, slotName } from "../frame/frame.js";
import { named, projected, rootOf } from "../places/places.js";

// An arrow of a function, with the marks `async` and `*` of its checked body.
export class ArrowRow implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly type: TypeId;
    readonly suspension: FunctionModifier | null;

    constructor(node: NodeId, type: TypeId, suspension: FunctionModifier | null) {
        this.node = node;
        this.type = type;
        this.suspension = suspension;
    }
}

// Arrows by the number of the closure. `first` is the number of the first one.
export class Arrows {
    readonly first: uint32;
    private rows: List<ArrowRow>;

    constructor(first: uint32) {
        this.first = first;
        this.rows = createList<ArrowRow>();
    }

    count(): uint32 {
        return rowCount(this.rows);
    }

    add(this: mut<Arrows>, node: NodeId, type: TypeId, suspension: FunctionModifier | null): void {
        appendRow(this.rows, new ArrowRow(node, type, suspension));
    }

    // The same in the order of the nodes. A contextual arrow can be typed after a later argument.
    insert(this: mut<Arrows>, node: NodeId, type: TypeId, suspension: FunctionModifier | null): void {
        this.add(node, type, suspension);
        for (let at = rowCount(this.rows) - 1; at > 0; at -= 1) {
            const later: ArrowRow = rowAt(this.rows, at - 1);
            if (later.node.position <= node.position) {
                break;
            }
            const last = exchangeRow(this.rows, at, later);
            exchangeRow(this.rows, at - 1, last);
        }
    }

    append(this: mut<Arrows>, other: Arrows): void {
        for (let i: uint32 = 0; i < rowCount(other.rows); i += 1) {
            appendRow(this.rows, rowAt(other.rows, i));
        }
    }

    at(closure: ClosureId): borrow<ArrowRow, this> {
        return rowAt(this.rows, closure.position - this.first);
    }
    node(closure: ClosureId): NodeId {
        return this.at(closure).node;
    }
    type(closure: ClosureId): TypeId {
        return this.at(closure).type;
    }
}

function base(rows: TypedRows, id: ExpressionId): ExpressionId | null {
    const form = rows.expressions.at(id).meaning;
    if (is<Projection>(form)) {
        return form.base;
    }
    if (is<Element>(form)) {
        return form.base;
    }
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
            if (next === null) {
                break;
            }
            root = next;
        }
        const name = rows.expressions.at(root).meaning;
        if (!is<Read>(name)) {
            throw new Error("Expected the name of a captured place");
        }
        const type = rows.expressions.at(capture.source).type;
        appendRow(
            result,
            new Enclosed(type, capture.access, slotName(rows.locals.at(name.local), roleWritten), capture.region),
        );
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
            if (known === null) {
                throw new Error("Unknown index in a captured place");
            }
            const index = unsigned(frame, known);
            const step = frame.builder.rows.steps.add(new ElementStep(index, row.type, null));
            frame.remember(current, step);
        }
        const next = base(rows, current);
        if (next === null) {
            throw new Error("Expected a captured place");
        }
        current = next;
    }
    const slot = named(frame, rows, root);
    if (slot === null) {
        throw new Error("Expected storage of a captured place");
    }
    return projected(frame, rows, leaf, slot, false);
}

// Every finding is at the arrow, also one about `move(arrow)`.
export function close(frame: mut<Frame>, rows: TypedRows, id: ExpressionId, arrow: ArrowValue): SlotId {
    let captures = new IdList<Capture>();
    for (let i: uint32 = 0; i < arrow.count; i += 1) {
        const capture = rows.captured(arrow, i);
        const source = rows.expressions.at(capture.source);
        const form = source.meaning;
        const place = captured(frame, rows, is<Transfer>(form) ? form.operand : capture.source);
        const scope = frame.scope();
        const value = frame.builder.loan(source.type, capture.access, scope);
        const origin = new Origin(arrow.arrow, roleWritten);
        const stored = frame.builder.rows.places.at(place).type;
        frame.occurrences.expression(frame.builder, origin, source.type);
        if (is<Transfer>(form)) {
            transfer(frame, origin, place, value, form.moving);
        } else {
            frame.emit(origin, new Borrow(value, place, capture.access, stored), new AcquirePhase());
        }
        const root = frame.builder.rows.places.at(place).root;
        const name = is<Id<Slot>>(root) ? new BindingRead(frame.builder.binding(root)) : new BindingRead(root);
        frame.occurrences.endExpression(frame.builder, name, capture.access, null);
        captures.append(
            frame.builder.rows.captures.add(new Capture(value, place, new Origin(capture.use, roleWritten))),
        );
    }
    const run = frame.builder.rows.pool.run(captures);
    const result = frame.temporary(rows.expressions.at(id).type);
    const body = frame.closure(arrow.arrow);
    frame.emit(
        new Origin(arrow.arrow, roleWritten),
        new ClosureBuild(result, body, run, rows.changes(id)),
        new CompletePhase(),
    );
    return result;
}
