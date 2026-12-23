import type { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import type { IdList } from "../base/id-list.js";
import type { BodyRows } from "../core/body.js";
import { Origin, roleWritten } from "../core/origin.js";
import { Place, type PlaceId, type Step, stepType, TargetStep, type Taken } from "../core/place.js";
import { Run } from "../core/run.js";
import { Slot, type SlotId } from "../core/slot.js";
import { Pin, Unpin } from "../core/transfer.js";
import { type borrow, Error, is, type ImplicitlyCopyable, type mut } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import { readPassing } from "../types/type-rows.js";
import { Scalar } from "../types/value.js";
import type { TypedRows } from "../typing/body.js";
import { Building, type ExpressionId, Payload, Projection, Read, type TypedExpression, View } from "../typing/expressions.js";
import type { Frame } from "./frame.js";
import { Segment } from "./places.js";

// A straight read of a named place, or a literal, cannot invalidate its surroundings.
function needsPin(rows: TypedRows, input: ExpressionId): boolean {
    let current = input;
    while (true) {
        const form = rows.expressions.at(current).meaning;
        if (is<Projection>(form)) current = form.base;
        else if (is<View>(form)) current = form.base;
        else if (is<Payload>(form)) current = form.base;
        else return !is<Scalar | string | Building | Read>(form);
    }
}

function pin(frame: mut<Frame>, node: NodeId, place: PlaceId): SlotId {
    const type = frame.builder.rows.places.at(place).type;
    const scope = frame.scope();
    const slot = frame.builder.loan(type, readPassing, scope);
    frame.emit(new Origin(node, roleWritten), new Pin(slot, place));
    return slot;
}

export function unpin(frame: mut<Frame>, node: NodeId, slot: SlotId | null): void {
    if (slot !== null) frame.emit(new Origin(node, roleWritten), new Unpin(slot));
}

// Use the prepared path, including the snapshots of any earlier indices.
export function pinParent(frame: mut<Frame>, rows: TypedRows, target: ExpressionId,
    destination: PlaceId, value: ExpressionId): SlotId | null {
    const data: borrow<BodyRows> = frame.builder.rows;
    const place = data.places.at(destination);
    const path = place.steps;
    if (path.count === 0 || !needsPin(rows, value)) return null;
    const root = place.root;
    if (!is<Id<Slot>>(root)) throw new Error("A constant cannot be written");
    const count = path.count - 1;
    if (is<TargetStep>(data.steps.at(data.pool.at(path, count)))) return null;
    const type = count === 0 ? data.slots.at(root).type : stepType(data.steps.at(data.pool.at(path, count - 1)));
    const parent = new Place(root, new Run<Step>(path.first, count), type);
    const id = frame.builder.rows.places.add(parent);
    return pin(frame, rows.expressions.at(target).node, id);
}

// Keep the selected parts before the index. Later indices do not yet have snapshots.
export function arrayPath(rows: TypedRows, segments: mut<Arena<Segment>>, prefix: IdList<TypedExpression>,
    base: ExpressionId, index: ExpressionId): Segment | null {
    if (!needsPin(rows, index)) return null;
    let path = new Segment(base, null);
    for (let i = prefix.count(); i > 0; i -= 1) {
        const next = segments.add(path);
        path = new Segment(prefix.at(i - 1), next);
    }
    return path;
}

export class ArrayPin implements ImplicitlyCopyable {
    readonly site: NodeId;
    private readonly path: Segment | null;

    constructor(site: NodeId, path: Segment | null) {
        this.site = site;
        this.path = path;
    }

    hold(frame: mut<Frame>, rows: TypedRows, segments: Arena<Segment>, root: Taken | null): SlotId | null {
        const path = this.path;
        if (path === null || root === null) return null;
        if (!is<Id<Slot>>(root)) throw new Error("Expected storage for an array");
        const place = path.place(frame, rows, root, segments);
        return pin(frame, this.site, place);
    }
}
