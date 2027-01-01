import { ProofOnly as ProofOnlyPhase, SelectPlace as SelectPlacePhase } from "../../core/bodies/structure.js";
import type { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import type { IdList } from "../../base/identity/list.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import { Place, type PlaceId, type Step, stepType, TargetStep, type Taken } from "../../core/storage/place.js";
import { Run, type BodyPool } from "../../core/storage/run.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { Pin, Unpin } from "../../core/operations/transfer.js";
import { type borrow, Error, is, type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { OpenNumber } from "../../types/builtins/open-numbers.js";
import { readPassing } from "../../types/rows/type-rows.js";
import { Scalar } from "../../types/domains/value.js";
import type { TypedRows } from "../../typing/rows/body.js";
import {
    Building,
    type ExpressionId,
    Projection,
    Read,
    type TypedExpression,
    View,
} from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";
import { Segment } from "./places.js";

// A straight read of a named place, or a literal, cannot invalidate its surroundings.
export function needsPin(rows: TypedRows, input: ExpressionId): boolean {
    let current = input;
    while (true) {
        const form = rows.expressions.at(current).meaning;
        if (is<Projection>(form)) {
            current = form.base;
        } else if (is<View>(form)) {
            current = form.base;
        } else {
            return !is<Scalar | OpenNumber | string | Building | Read>(form);
        }
    }
}

export function hold(frame: mut<Frame>, node: NodeId, place: PlaceId): SlotId {
    const type = frame.builder.rows.places.at(place).type;
    const scope = frame.scope();
    const slot = frame.builder.loan(type, readPassing, scope, null);
    frame.emit(new Origin(node, roleWritten), new Pin(slot, place), new SelectPlacePhase());
    return slot;
}

export function unpin(frame: mut<Frame>, node: NodeId, slot: SlotId | null): void {
    if (slot !== null) {
        frame.emit(new Origin(node, roleWritten), new Unpin(slot), new ProofOnlyPhase());
    }
}

// Use the prepared path, including the snapshots of any earlier indices.
export function pinParent(
    frame: mut<Frame>,
    rows: TypedRows,
    node: NodeId,
    destination: PlaceId,
    value: ExpressionId,
): SlotId | null {
    const data: borrow<BodyRows> = frame.builder.rows;
    const place = data.places.at(destination);
    const path = place.steps;
    if (path.count === 0 || !needsPin(rows, value)) {
        return null;
    }
    const root = place.root;
    if (!is<Id<Slot>>(root)) {
        throw new Error("A constant cannot be written");
    }
    const count = path.count - 1;
    if (is<TargetStep>(data.steps.at(data.pool.at(path, count)))) {
        return null;
    }
    const type = count === 0 ? data.slots.at(root).type : stepType(data.steps.at(data.pool.at(path, count - 1)));
    const parent = new Place(root, new Run<Step, BodyPool>(path.first, count), type);
    const id = frame.builder.rows.places.add(parent);
    return hold(frame, node, id);
}

// Keep the selected parts before the index. Later indices do not yet have snapshots.
export function arrayPath(segments: mut<Arena<Segment>>, prefix: IdList<TypedExpression>, base: ExpressionId): Segment {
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
        if (root === null) {
            return null;
        }
        if (!is<Id<Slot>>(root)) {
            throw new Error("Expected storage for an array");
        }
        return this.path.place(frame, rows, root, segments);
    }

    hold(frame: mut<Frame>, place: PlaceId): SlotId {
        return hold(frame, this.site, place);
    }
}
