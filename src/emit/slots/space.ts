import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import type { PlaceId } from "@core/storage/place";
import { Detached, type Expression } from "../../tree/expression.js";
import type { Program } from "@program/rows/program";
import { Begin } from "@core/operations/build";
import { FieldStep } from "@core/storage/place";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { ByFlag, type Release } from "@core/bodies/release";
import { Returning, Value, type Waiting } from "@core/bodies/ways";
import type { Verified } from "@core/bodies/verified";
import type { Slot } from "@core/storage/slot";
import { is, move, type mut, type uint32 } from "@platform/core";
import { createList, type List, appendRow } from "@platform/list";
import type { Retained } from "@program/targets/control/releases";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";

// Rust cannot relate a conditional move to a separate boolean.
export function manualSlots(code: Verified): Uint32Vector {
    let manual = zeros(code.body.slotCount());
    for (let i: uint32 = 0; i < code.releaseCount(); i += 1) {
        const step = code.release(new Id<Release>(i));
        if (!is<ByFlag>(step.when)) continue;
        const root = code.body.place(step.place).root;
        if (is<Id<Slot>>(root)) manual.replace(root.position, 1);
    }
    for (let i: uint32 = 0; i < code.waitingCount(); i += 1) {
        const reason = code.waiting(new Id<Waiting>(i)).reason;
        if (!is<Returning>(reason)) continue;
        const result = reason.result;
        if (is<Value>(result)) manual.replace(result.slot.position, 1);
    }
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op = code.body.row(id).operation;
        if (is<Begin>(op)) manual.replace(op.result.position, 2);
    }
    return move(manual);
}

export function keptStorage(code: Verified, frame: Frame, tree: Tree): List<Retained> {
    let kept = createList<Retained>();
    for (let i: uint32 = 0; i < code.releaseCount(); i += 1) {
        const step = code.release(new Id<Release>(i));
        const root = code.body.place(step.place).root;
        if (!is<Id<Slot>>(root)) continue;
        if (frame.building(root) && frame.assembled) continue;
        if (frame.building(root) || tree.bindings.at(frame.name(root)).manual || frame.layout.releasing.has(step.type)) {
            appendRow<Retained>(kept, step.place);
        }
    }
    return move(kept);
}

export function guardedFields(program: Program, layout: Layout, type: TypeId): uint32 {
    const fields = program.fieldsOf(type);
    if (fields === null) return 0;
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const field = program.field(program.at(fields, i));
        if (field.content.owned() && !layout.bitwise(field.type) && !layout.releasing.has(field.type)) return fields.count;
    }
    return 0;
}

export function detached(tree: mut<Tree>, frame: Frame, code: Verified, place: PlaceId, value: Id<Expression>): Id<Expression> {
    const path = code.body.place(place);
    const root = path.root;
    if (!is<Id<Slot>>(root)) return value;
    const binding = frame.name(root);
    if (tree.bindings.at(binding).guarded === 0) return value;
    if (path.steps.count === 0) return tree.expressions.add(new Detached(binding, null, value));
    if (path.steps.count !== 1) return value;
    const step = code.body.step(code.body.at(path.steps, 0));
    if (!is<FieldStep>(step)) return value;
    return tree.expressions.add(new Detached(binding, step.position, value));
}
