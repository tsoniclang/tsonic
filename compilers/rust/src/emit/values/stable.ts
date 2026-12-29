import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import { Scope } from "@core/operations/control";
import { Write } from "@core/operations/transfer";
import type { Verified } from "@core/bodies/verified";
import type { Block } from "@core/storage/block";
import { ArmStep, type Place } from "@core/storage/place";
import type { Slot } from "@core/storage/slot";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import { stableArm } from "@program/targets/control/storage";
import { Binding } from "../../tree/binding.js";
import { throughReference } from "./place.js";
import { Hold, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Ending } from "../releases/ending.js";
import { Forms } from "../types/typing.js";
import { tag } from "./union.js";

function field(code: Verified, block: Block, position: uint32): Place | null {
    let id = code.body.operation(block, position);
    while (code.reached(id)) {
        const op = code.body.row(id).operation;
        if (is<Write>(op)) {
            return code.body.place(op.place);
        }
        if (!is<Scope>(op) || op.body.count !== 1) {
            return null;
        }
        id = code.body.operation(op.body, 0);
    }
    return null;
}

// A matched reference lives only across this series of field stores.
// Neither the owner nor a field value is copied into the binding.
export function bindArm(
    tree: mut<Tree>,
    ending: Ending,
    block: Block,
    first: uint32,
    out: mut<IdList<Statement>>,
): uint32 {
    const code: borrow<Verified> = ending.code;
    const next = first + 1;
    if (next >= block.count) {
        return next;
    }
    const place = field(code, block, first);
    if (place === null || place.steps.count < 2) {
        return next;
    }
    const root = place.root;
    const arm = code.body.step(code.body.at(place.steps, 0));
    if (!is<Id<Slot>>(root) || !is<ArmStep>(arm)) {
        return next;
    }
    const frame = ending.frame;
    const name = frame.name(root);
    if (tree.bindings.at(name).manual || frame.building(root) || frame.layout.boxes.has(arm.type)) {
        return next;
    }
    let last = first;
    while (last + 1 < block.count && field(code, block, last + 1) !== null && stableArm(code, block, last, last + 1)) {
        last += 1;
    }
    if (last === first) {
        return next;
    }
    const binding = tree.bindings.add(new Binding(null, "payload", false, null));
    const owner = tree.place(name, true, true);
    let hold = new Hold(binding, owner);
    hold.variant = tag(tree, new Forms(ending.program, frame.layout), code.body.slot(root).type, arm.type, false);
    out.append(tree.addStatement(hold));
    const local = tree.read(binding);
    const payload = throughReference(tree, local);
    tree.activeArm = payload;
    return last + 1;
}
