import type { Block } from "@core/storage/block";
import type { Plan } from "../slots/plan.js";
import type { BodyRows } from "@core/bodies/body";
import { Id } from "@base/identity/id";
import type { Bound } from "@core/operations/compute";
import type { OperationId } from "@core/operations/operation";
import { Borrow, Copy, Move, Write } from "@core/operations/transfer";
import type { Constant } from "@core/storage/constant";
import { ElementStep, type PlaceId } from "@core/storage/place";
import type { Slot } from "@core/storage/slot";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import { runtimeCheckedelement } from "../../runtime/catalog.js";
import { runtimeCall3 } from "../adapters/apply.js";
import { viewed } from "../adapters/view.js";
import type { ExpressionId } from "../frame/expression.js";
import { behind, type Frame, heldChange, heldRead, holding } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { pointerTo, valueType } from "../types/typing.js";
import { placeUntil } from "../values/place.js";

// A read eliminated by in-place extension leaves only its possible failure.
export function following(source: Source, plan: Plan, block: Block, position: uint32, test: boolean): OperationId | null {
    const next = source.elements.following(source.code, block, position, test);
    if (next === null || plan.appends.skip(next) || source.spared(next)) return null;
    return next;
}

// The bound owns the failure edge. Only its successful path gets the checked reference.
export function selectElement(frame: mut<Frame>, source: Source, id: OperationId, bound: Bound, index: ExpressionId): boolean {
    const next = frame.following;
    if (next === null) return false;
    const length = bound.length;
    if (!is<Id<Constant>>(length)) {
        const slot = source.place(length).root;
        if (!is<Id<Slot>>(slot) || !source.nested(slot)) return false;
    }
    const rows: borrow<BodyRows> = source.code.body.rows;
    const op = rows.operations.at(next).operation;
    let target: PlaceId;
    if (is<Borrow>(op)) target = op.place;
    else if (is<Copy>(op)) target = op.place;
    else if (is<Move>(op)) target = op.place;
    else if (is<Write>(op)) target = op.place;
    else return false;
    const place = source.place(target);
    const root = place.root;
    if (is<Id<Slot>>(root) && source.nested(root)) return false;
    for (let n: uint32 = 0; n < place.steps.count; n += 1) {
        const step = rows.steps.at(rows.pool.at(place.steps, n));
        if (!is<ElementStep>(step)) continue;
        const check = step.bound;
        if (check === null || check !== id.position) continue;
        const change = is<Write | Move>(op) || (is<Borrow>(op) && op.access.mutable());
        const base = placeUntil(frame, source, target, n);
        const view = viewed(frame.link, base.type, base.value);
        const site = frame.link.place(rows.operations.at(id).origin);
        const value = runtimeCall3(frame.link, runtimeCheckedelement, view, index, site);
        const held = change ? heldChange : heldRead;
        const item = valueType(frame.link, step.type);
        const type = pointerTo(frame.link, item, change);
        const pointer = holding(frame.link, value, held);
        const saved = frame.keep(pointer, type);
        const element = behind(frame.link.tree, saved, held);
        frame.selections.insert(id.position, 0, element.position);
        // The saved pointer still projects from this base for argument and result placement.
        frame.selections.insert(saved.position, 1, base.value.position);
        return true;
    }
    return false;
}
