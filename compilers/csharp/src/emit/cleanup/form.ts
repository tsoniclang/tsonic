// The end of a generic struct. One method serves all applications: a field that the parameters write ends through their
// policies, and any other field ends as it does in a struct without parameters.
import { rowAt, rowCount } from "@platform/list";
import { Cleanup } from "@core/storage/layout";
import type { InstanceId } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { Releasing } from "@program/targets/releasing";
import { carrierBlock, carrierUnsafeCell, carrierWord } from "@types/rows/carrier";
import type { TypeId } from "@types/rows/type-rows";
import { fieldAt, fieldRun, identity } from "../../layout/class.js";
import type { Layout } from "../../layout/layout.js";
import { storedInput } from "../../layout/loan.js";
import type { Scopes } from "../../layout/scopes.js";
import { storage } from "../../layout/shape.js";
import type { Shapes } from "../../layout/size.js";
import { endMethod } from "../../layout/typing.js";
import { ArmTest, fieldMember, Member, Reference } from "../../tree/expression.js";
import type { Struct } from "../../tree/item.js";
import { Routine, Variable } from "../../tree/routine.js";
import { If, Line, ReleaseValue } from "../../tree/statement.js";
import type { Type } from "../../tree/type.js";
import { itemSlot } from "../types/declared.js";
import { EndStack, stepRelease } from "./step.js";

export function formEnd(layout: Layout, scopes: Scopes, item: Struct, members: TypeId[]): Routine | null {
    if (!item.type.storage()) {
        return null;
    }
    const shapes: borrow<Shapes> = layout.shapes;
    const program: borrow<Program> = shapes.program;
    const releasing: borrow<Releasing> = layout.releasing;
    const steps = new EndStack(shapes, releasing);
    let end = new Routine(item.id, item.type);
    end.receiver = 0;
    end.variables.push(new Variable(item.type, "ref ", 0));
    for (const type of members) {
        if (releasing.group(type) !== null || identity(program, type)) {
            throw new Error("A generic type that owns itself has no end of its own yet: " + item.stem);
        }
        if (shapes.selected.facts.needsExecutorRelease(type)) {
            throw new Error("The end of a generic type cannot wait yet: " + item.stem);
        }
        if (releasing.throws(type)) {
            end.collecting = true;
        }
    }
    hook(steps, item, members, end);
    if (item.tags.len() === 0) {
        const first = members[0];
        let i = fieldRun(program, first).count;
        while (i !== 0) {
            i -= 1;
            if (!fieldAt(program, first, i).content.owned()) {
                continue;
            }
            let types: TypeId[] = [];
            for (const type of members) {
                types.push(fieldAt(program, type, i).type);
            }
            let place = new Reference(0);
            place.fields.push(fieldMember(first.position, i));
            part(steps, scopes, item.fields[i], types, move(place), end);
        }
        return move(end);
    }
    for (let i: uint32 = 0; i < item.tags.len(); i += 1) {
        let types: TypeId[] = [];
        for (const type of members) {
            types.push(program.types.member(type, armAt(program, type, i)));
        }
        arm(steps, scopes, item, i, types, end);
    }
    return move(end);
}

// The position of an alternative among the members of its union. Absence has no place in the struct.
function armAt(program: Program, type: TypeId, index: uint32): uint32 {
    let seen: uint32 = 0;
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        if (program.types.withoutAbsence(program.types.member(type, i)).same(program.types.member(type, i))) {
            if (seen === index) {
                return i;
            }
            seen += 1;
        }
    }
    throw new Error("Missing an alternative of a generic union");
}

function hook(steps: EndStack, item: Struct, members: TypeId[], end: mut<Routine>): void {
    const program: borrow<Program> = steps.program;
    const shapes: borrow<Shapes> = steps.shapes;
    let chosen: InstanceId | null = null;
    let fails = false;
    for (const type of members) {
        const cleanup = program.cleanup(type);
        if (is<Cleanup>(cleanup) && cleanup.hook !== null) {
            chosen = cleanup.hook;
            fails = fails || steps.releasing.hookThrows(type);
        }
    }
    if (chosen === null) {
        return;
    }
    const number = shapes.selected.facts.bodies.instance(chosen);
    const body = shapes.body(number);
    const formal = body.signature.receiver;
    if (!shapes.table.routines.open(number) || (formal !== null && storedInput(shapes, body, formal, item.type))) {
        throw new Error("The cleanup of a generic type needs one body for all its applications: " + item.stem);
    }
    let invoke = new ReleaseValue(new Reference(0), number, "");
    invoke.collect = end.collecting && fails;
    end.add(move(invoke), new Line("", 1, 1, true));
}

// Only the active alternative has an end.
function arm(steps: EndStack, scopes: Scopes, item: Struct, index: uint32, types: TypeId[], end: mut<Routine>): void {
    const tag = item.tags[index];
    const yes = end.child();
    end.enter(yes);
    let place = new Reference(0);
    place.fields.push(new Member("Data", null));
    place.fields.push(new Member("a", tag));
    part(steps, scopes, item.fields[index], types, move(place), end);
    end.leave();
    if (end.blocks[yes].nodes.len() === 0) {
        return;
    }
    let active = new ArmTest(new Reference(0));
    active.tags.push(tag);
    const at = end.expressions.len();
    end.expressions.push(move(active));
    end.expressionTypes.push(end.result);
    end.add(new If(at, yes, null), new Line("", 1, 1, true));
}

// The applications agree on the form of a field, but not on whether its value has anything to end.
function part(
    steps: EndStack,
    scopes: Scopes,
    slot: Type,
    types: TypeId[],
    place: owned<Reference>,
    end: mut<Routine>,
): void {
    const program: borrow<Program> = steps.program;
    const line = new Line("", 1, 1, true);
    const carrier = program.types.carrier(types[0]);
    if (carrier !== null && carrierWord.same(carrier.kind)) {
        return;
    }
    let release = new ReleaseValue(move(place), null, "");
    if (carrier !== null && carrierBlock.same(carrier.kind)) {
        release.block = true;
        end.add(move(release), line);
        return;
    }
    let active = false;
    let fails = false;
    for (const type of types) {
        const held = program.types.carrier(type);
        const inside = held === null ? type : held.element;
        active = active || steps.releasing.has(inside) || storage(steps.shapes, inside);
        fails = fails || steps.releasing.throws(inside);
    }
    if (!active) {
        return;
    }
    if (slot.declared === null) {
        stepRelease(steps, types[0], release.place, end, null);
        return;
    }
    release.collect = end.collecting && fails;
    if (carrier !== null && carrierUnsafeCell.same(carrier.kind)) {
        release.retireWith = endMethod(steps.shapes, itemSlot(steps.shapes, scopes, slot, carrier.element));
    } else {
        release.slot = slot;
    }
    end.add(move(release), line);
}
