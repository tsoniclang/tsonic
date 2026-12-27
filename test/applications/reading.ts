import { Id } from "@base/identity/id";
import type { OperationRow } from "@core/operations/operation";
import type { InstanceKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { Verified } from "@core/bodies/verified";
import { inputSlot } from "../../src/layout/model/input.js";
import type { borrow, uint32 } from "@platform/core";
import { createList } from "@platform/list";
import { BodyList } from "@program/rows/body-list";
import { Outline } from "@program/rows/outline";
import type { Slot } from "@core/storage/slot";
import { project, type Retained } from "@program/targets/control/releases";
import { Levels } from "../../src/emit/slots/levels.js";
import { ActionReads } from "../../src/emit/slots/actions.js";
import { directNext } from "../../src/emit/control/next.js";

export function immediate(program: Program, operation: uint32): uint32 | null {
    const next = directNext(program.instance(new Id<InstanceKey>(0)).code, new Id<OperationRow>(operation));
    return next === null ? null : next.position;
}

export function expressionInputs(program: Program, operation: uint32): uint32 {
    const code: borrow<Verified> = program.instance(new Id<InstanceKey>(0)).code;
    const uses = code.uses(new Id<OperationRow>(operation));
    let count: uint32 = 0;
    for (let index: uint32 = 0; index < uses.count; index += 1) {
        if (inputSlot(code, code.use(code.at(uses, index))) !== null) count += 1;
    }
    return count;
}

// Exercise the compiler's binding analysis alone with the shared control fixture.
// BodyList is the index of all bodies in this hand-built program.
export function ticketBindings(program: Program): boolean {
    const bodies = new BodyList(program);
    const code: borrow<Verified> = bodies.code(program, 0);
    const projection = project(program, bodies, 0, createList<Retained>());
    const outline = new Outline(code.body);
    const levels = new Levels(outline, projection, code);
    const actions = new ActionReads(code, projection, outline);
    const wait = new Id<OperationRow>(11);
    const hook = new Id<OperationRow>(13);
    if (!levels.guardedAt(wait) || levels.guardedAt(hook)) return false;
    if (!levels.at(levels.operation(wait)).same(wait)) return false;
    if (!actions.at(wait, new Id<Slot>(4))) return false;
    if (actions.at(new Id<OperationRow>(10), new Id<Slot>(4))) return false;
    return actions.at(new Id<OperationRow>(0), new Id<Slot>(0));
}
