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
import { OpenNumber } from "../types/open-numbers.js";
import { readPassing } from "../types/type-rows.js";
import { Scalar } from "../types/value.js";
import type { TypedRows } from "../typing/body.js";
import { Building, type ExpressionId, Payload, Projection, Read, type TypedExpression, View } from "../typing/expressions.js";
import type { Frame } from "./frame.js";
import { Segment } from "./places.js";

// A straight read of a named place, or a literal, cannot invalidate its surroundings.
export function needsPin(rows: TypedRows, input: ExpressionId): boolean {
    let current = input;
    while (true) {
        const form = rows.expressions.at(current).meaning;
        if (is<Projection>(form)) current = form.base;
        else if (is<View>(form)) current = form.base;
        else if (is<Payload>(form)) current = form.base;
        else return !is<Scalar | OpenNumber | string | Building | Read>(form);
    }
}

export function hold(frame: mut<Frame>, node: NodeId, place: PlaceId): SlotId {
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
export function pinParent(frame: mut<Frame>, rows: TypedRows, node: NodeId, destination: PlaceId, value: ExpressionId): SlotId | null {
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
    return hold(frame, node, id);
}

// Keep the selected parts before the index. Later indices do not yet have snapshots.
export function arrayPath(segments: mut<Arena<Segment>>, prefix: IdList<TypedExpression>,
    base: ExpressionId): Segment {
    let path = new Segment(base, null);
    for (let i = prefix.count(); i > 0; i -= 1) {
        const next = segments.add(path);
        path = new Segment(prefix.at(i - 1), next);
    }
    return path;
}

// The place of an array or a list whose element is selected.
export class ArrayPin implements ImplicitlyCopyable {
    readonly site: NodeId;
    private readonly path: Segment;

    constructor(site: NodeId, path: Segment) {
        this.site = site;
        this.path = path;
    }

    place(frame: mut<Frame>, rows: TypedRows, segments: Arena<Segment>, root: Taken | null): PlaceId | null {
        if (root === null) return null;
        if (!is<Id<Slot>>(root)) throw new Error("Expected storage for an array");
        return this.path.place(frame, rows, root, segments);
    }

    hold(frame: mut<Frame>, place: PlaceId): SlotId { return hold(frame, this.site, place); }
}
