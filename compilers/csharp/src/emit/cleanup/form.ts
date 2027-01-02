// The end of a struct. One method serves all applications of a generic one: the cleanup function of the author, and then
// each field as the declaration writes it, the last one first.
//     internal void End() { this.rows.End(); this = default; }
import type { InstanceId } from "@core/storage/key";
import { Cleanup } from "@core/storage/layout";
import type { Program } from "@program/rows/program";
import { carrierBlock } from "@types/rows/carrier";
import type { TypeId } from "@types/rows/type-rows";
import { fieldAt, fieldRun } from "../../layout/class.js";
import type { Layout } from "../../layout/layout.js";
import { storedInput } from "../../layout/loan.js";
import type { Scopes } from "../../layout/scopes.js";
import { storage } from "../../layout/shape.js";
import type { Shapes } from "../../layout/size.js";
import { structType } from "../../layout/typing.js";
import { absence } from "../../layout/union.js";
import { ArmTest, fieldMember, Member, Reference } from "../../tree/expression.js";
import type { Struct } from "../../tree/item.js";
import { Routine, Variable } from "../../tree/routine.js";
import { If, Line, ReleaseValue } from "../../tree/statement.js";
import { endPart, Ending, EndStack, recursive } from "./step.js";

// `members` are the closed types of the struct. Null if its values have no end.
export function formEnd(layout: Layout, scopes: mut<Scopes>, item: Struct, members: TypeId[]): Routine | null {
    const own = item.handle ?? item.type;
    if (!own.storage()) {
        return null;
    }
    const program: borrow<Program> = layout.shapes.program;
    let steps = new EndStack(layout, scopes);
    let end = new Routine(item.id, own);
    end.variables.push(new Variable(own, "ref ", 0));
    if (structType(layout.shapes, members[0]).called) {
        end.executor = layout.executor;
    }
    for (const type of members) {
        end.collecting = end.collecting || steps.releasing.throws(type);
        end.stepped = end.stepped || recursive(steps, type);
    }
    if (end.stepped || item.handle !== null) {
        end.variables[0].name = "value";
    } else {
        end.receiver = 0;
    }
    hook(steps, members, end);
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
            if (item.handle !== null) {
                let object = new Member("object", first.position);
                object.armType = item.type;
                place.fields.push(object);
            }
            place.fields.push(fieldMember(first.position, i));
            const part = endingOf(steps, types);
            if (part.active) {
                endPart(steps, new Ending(item.fields[i], types[0], part.fails), move(place), end);
            }
        }
    }
    for (let i: uint32 = 0; i < item.tags.len(); i += 1) {
        let types: TypeId[] = [];
        for (const type of members) {
            types.push(program.types.member(type, armAt(program, type, i)));
        }
        arm(steps, item, i, types, end);
    }
    // The handle alone goes where the object has nothing to end.
    return item.handle !== null && end.statements.len() === 0 ? null : move(end);
}

// The position of an alternative among the members of its union. Absence has no place in the struct.
function armAt(program: Program, type: TypeId, index: uint32): uint32 {
    let seen: uint32 = 0;
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        if (!absence(program, program.types.member(type, i))) {
            if (seen === index) {
                return i;
            }
            seen += 1;
        }
    }
    throw new Error("Missing an alternative of a union");
}

function hook(steps: EndStack, members: TypeId[], end: mut<Routine>): void {
    const program: borrow<Program> = steps.program;
    const shapes: borrow<Shapes> = steps.shapes;
    let chosen: InstanceId | null = null;
    let fails = false;
    for (const type of members) {
        const cleanup = program.cleanup(type);
        const found = is<Cleanup>(cleanup) ? cleanup.hook : null;
        // An application that the program never ends has no body of its hook.
        if (found !== null && shapes.selected.facts.index.body(shapes.selected.facts.bodies.instance(found))) {
            chosen = found;
            fails = fails || steps.releasing.hookThrows(type);
        }
    }
    if (chosen === null) {
        return;
    }
    const number = shapes.selected.facts.bodies.instance(chosen);
    const body = shapes.body(number);
    const formal = body.signature.receiver;
    let invoke = new ReleaseValue(new Reference(0), shapes.table.routines.first(number));
    if (formal !== null && storedInput(shapes, body, formal, end.result)) {
        invoke.storedReceiver = end.result;
    }
    invoke.collect = end.collecting && fails;
    end.add(move(invoke), new Line("", 1, 1, true));
}

// Only the active alternative has an end.
function arm(steps: mut<EndStack>, item: Struct, index: uint32, types: TypeId[], end: mut<Routine>): void {
    const part = endingOf(steps, types);
    if (!part.active) {
        return;
    }
    const tag = item.tags[index];
    const yes = end.child();
    end.enter(yes);
    let place = new Reference(0);
    place.fields.push(new Member("Data", null));
    place.fields.push(new Member("a", tag));
    endPart(steps, new Ending(item.fields[index], types[0], part.fails), move(place), end);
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

// What the applications need for one field. They agree on its form, but not on whether its value has anything to end.
class PartNeed {
    readonly active: boolean;
    readonly fails: boolean;

    constructor(active: boolean, fails: boolean) {
        this.active = active;
        this.fails = fails;
    }
}

function endingOf(steps: EndStack, types: TypeId[]): PartNeed {
    let active = false;
    let fails = false;
    for (const type of types) {
        const carrier = steps.program.types.carrier(type);
        const inside = carrier === null ? type : carrier.element;
        active =
            active ||
            (carrier !== null && carrierBlock.same(carrier.kind)) ||
            steps.releasing.has(inside) ||
            storage(steps.shapes, inside);
        fails = fails || steps.releasing.throws(inside);
    }
    return new PartNeed(active, fails);
}
