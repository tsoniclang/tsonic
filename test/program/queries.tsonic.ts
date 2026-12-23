import { Id } from "../../src/base/id.js";
import type { Body } from "../../src/core/body.js";
import type { ClassLayout, InterfaceLayout } from "../../src/core/layout.js";
import type { InstanceKey } from "../../src/core/key.js";
import type { OperationRow } from "../../src/core/operation.js";
import type { borrow, uint32 } from "../../src/platform/core.js";
import { appendRow, createList } from "../../src/platform/list.js";
import { BodyList, SlotSpace } from "../../src/program/body-list.js";
import type { Entry } from "../../src/program/boundary.js";
import { written } from "../../src/program/order.js";
import { Outline } from "../../src/program/outline.js";
import type { Program } from "../../src/program/program.js";
import { Reach } from "../../src/program/reach.js";
import { TypeContents } from "../../src/program/type-contents.js";
import { textOfInstance, textOfType } from "../../src/program/type-text.js";
import type { ModuleKey } from "../../src/source/project.js";
import type { TypeRow } from "../../src/types/type-rows.js";

export function instanceCount(program: Program): uint32 { return program.rows.instances.count(); }
export function instanceText(program: Program, position: uint32): string { return textOfInstance(program, new Id<InstanceKey>(position)); }

export function typeCount(program: Program): uint32 { return program.types.count(); }
export function typeOpen(program: Program, position: uint32): boolean { return program.types.open(new Id<TypeRow>(position)); }
export function typeText(program: Program, position: uint32): string { return textOfType(program, new Id<TypeRow>(position)); }

export function classCount(program: Program): uint32 { return program.rows.classes.count(); }
export function className(program: Program, position: uint32): string { return program.rows.classes.at(new Id<ClassLayout>(position)).name; }
export function classId(program: Program, position: uint32): string | null {
    return program.rows.classes.at(new Id<ClassLayout>(position)).form.external;
}
export function interfaceCount(program: Program): uint32 { return program.rows.interfaces.count(); }
export function interfaceName(program: Program, position: uint32): string {
    return program.rows.interfaces.at(new Id<InterfaceLayout>(position)).name;
}

export function contents(program: Program): TypeContents { return new TypeContents(program); }
export function reads(rows: TypeContents, type: uint32): boolean { return rows.reads(new Id<TypeRow>(type)); }
export function changes(rows: TypeContents, type: uint32): boolean { return rows.changes(new Id<TypeRow>(type)); }
export function functions(rows: TypeContents, type: uint32): boolean { return rows.functions(new Id<TypeRow>(type)); }
export function interfaces(rows: TypeContents, type: uint32): boolean { return rows.interfaces(new Id<TypeRow>(type)); }
export function group(rows: TypeContents, type: uint32): uint32 | null { return rows.group(new Id<TypeRow>(type)); }

export function line(program: Program, module: uint32, offset: uint32): uint32 { return program.position(new Id<ModuleKey>(module), offset).line; }
export function column(program: Program, module: uint32, offset: uint32): uint32 {
    return program.position(new Id<ModuleKey>(module), offset).column;
}

// What one entry needs.
export function reachOf(program: Program, entry: uint32): Reach {
    let entries = createList<Entry>();
    appendRow(entries, program.rows.entries.at(new Id<Entry>(entry)));
    return new Reach(program, entries);
}
export function reaches(reach: Reach, instance: uint32): boolean { return reach.instances.at(instance) !== 0; }
export function linked(reach: Reach, instance: uint32): boolean { return reach.linkedInstances.at(instance) !== 0; }
export function reachedBodies(reach: Reach): uint32 { return reach.bodies.count(); }

// Whether an operation of this instance can fail.
export function failing(program: Program, instance: uint32): boolean {
    const code = new BodyList(program).code(program, instance);
    for (let position: uint32 = 0; position < code.facts.operations.count(); position += 1) {
        if (code.facts.operations.at(new Id<OperationRow>(position)).fails) return true;
    }
    return false;
}

export function waits(program: Program, body: uint32): boolean { return new BodyList(program).form(program, body).waits; }
export function yields(program: Program, body: uint32): boolean { return new BodyList(program).form(program, body).yields; }
export function bodyCount(program: Program): uint32 { return new BodyList(program).count; }

// Whether the order, the tree of blocks and the operations of each body agree.
export function consistent(program: Program): boolean {
    const bodies = new BodyList(program);
    const slots = new SlotSpace(program, bodies);
    let before: uint32 = 0;
    for (let number: uint32 = 0; number < bodies.count; number += 1) {
        const body: borrow<Body> = bodies.code(program, number).body;
        if (!agree(body)) return false;
        const last = slots.result(program, bodies, number);
        if (last < before || last >= slots.count) return false;
        before = last + 1;
    }
    return before === slots.count;
}

function agree(body: Body): boolean {
    const order = written(body.rows, body.root);
    const outline = new Outline(body);
    let block: uint32 = 0;
    for (let position: uint32 = 0; position < order.count(); position += 1) {
        const id = order.at(position);
        const spot = outline.spot(id);
        if (!outline.operation(body.rows, spot).same(id) || !outline.within(0, id)) return false;
        if (spot.block > block) block = spot.block;
        if (spot.block === 0) continue;
        const owner = new Id<OperationRow>(outline.owner(spot.block) - 1);
        // An operation comes before those in its blocks.
        if (!outline.contains(owner, id) || outline.spot(owner).block >= spot.block) return false;
        if (position === 0) return false;
    }
    return block < outline.count();
}
