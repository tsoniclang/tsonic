import { payloadOf } from "../../layout/generic/spelling.js";
import { type GenericForm } from "../../layout/generic/classes.js";
import { Id } from "@base/identity/id";
import { kindList } from "@types/domains/domains";
import { ownCycle } from "./cycle.js";
// The end of a generic struct. One method serves all applications: a field that the parameters write ends through their
// policies, and any other field ends as it does in a struct without parameters.
import { Cleanup } from "@core/storage/layout";
import type { InstanceId } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { Releasing } from "@program/targets/releasing";
import { carrierBlock, carrierUnsafeCell, carrierWord } from "@types/rows/carrier";
import { type TypeId, type TypeRow } from "@types/rows/type-rows";
import { fieldAt, fieldRun, identity } from "../../layout/class.js";
import type { Layout } from "../../layout/layout.js";
import { storedInput } from "../../layout/loan.js";
import { type Scopes, Written } from "../../layout/scopes.js";
import { storage } from "../../layout/shape.js";
import type { Shapes } from "../../layout/size.js";
import { elementEnd, slotType, slotName, itemPolicy } from "../../layout/typing.js";
import { ArmTest, fieldMember, Member, Reference } from "../../tree/expression.js";
import type { Struct } from "../../tree/item.js";
import { Routine, Variable } from "../../tree/routine.js";
import { If, Line, ReleaseValue } from "../../tree/statement.js";
import type { Type } from "../../tree/type.js";
import { itemSlot } from "../types/declared.js";
import { EndStack, stepRelease, location } from "./step.js";
import { absence } from "../../layout/union.js";

// The ends of a generic struct are written with its parameters in scope.
class FormEnd {
    readonly steps: borrow<EndStack, steps>;
    readonly scopes: borrow<Scopes, scopes>;

    constructor(steps: EndStack, scopes: Scopes) {
        this.steps = steps;
        this.scopes = scopes;
    }
}

export function formEnd(layout: Layout, scopes: Scopes, item: Struct, members: TypeId[]): Routine | null {
    const own = item.handle ?? item.type;
    if (!own.storage()) {
        return null;
    }
    const shapes: borrow<Shapes> = layout.shapes;
    const program: borrow<Program> = shapes.program;
    const releasing: borrow<Releasing> = layout.releasing;
    const steps = new EndStack(shapes, releasing);
    let end = new Routine(item.id, own);
    end.variables.push(new Variable(own, "ref ", 0));
    const declared: borrow<GenericForm | null> = shapes.table.generics.form(members[0]);
    if (declared !== null && declared.called) {
        end.executor = layout.executor;
    }
    for (const type of members) {
        if (releasing.throws(type)) {
            end.collecting = true;
        }
    }
    for (const type of members) {
        if (ownCycle(program, shapes.table.definitions, type)) {
            end.stepped = true;
        }
    }
    if (end.stepped || item.handle !== null) {
        end.variables[0].name = "value";
    } else {
        end.receiver = 0;
    }
    hook(steps, item, members, end);
    const form = new FormEnd(steps, scopes);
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
            part(form, item.fields[i], types, move(place), end);
        }
        return move(end);
    }
    for (let i: uint32 = 0; i < item.tags.len(); i += 1) {
        let types: TypeId[] = [];
        for (const type of members) {
            types.push(program.types.member(type, armAt(program, type, i)));
        }
        arm(form, item, i, types, end);
    }
    return move(end);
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
    throw new Error("Missing an alternative of a generic union");
}

function hook(steps: EndStack, item: Struct, members: TypeId[], end: mut<Routine>): void {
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
    const form: borrow<GenericForm | null> = shapes.table.generics.form(members[0]);
    const forwarded = form === null ? "" : form.hook;
    const open = shapes.table.routines.open(number) || !forwarded.isEmpty();
    if (!open) {
        throw new Error("The cleanup of a generic type needs one body for all its applications: " + item.stem);
    }
    let invoke = new ReleaseValue(new Reference(0), number, "");
    invoke.forwarded = forwarded;
    if (forwarded.isEmpty() && formal !== null && storedInput(shapes, body, formal, end.result)) {
        invoke.storedReceiver = end.result;
    }
    invoke.collect = end.collecting && fails;
    end.add(move(invoke), new Line("", 1, 1, true));
}

// Only the active alternative has an end.
function arm(form: FormEnd, item: Struct, index: uint32, types: TypeId[], end: mut<Routine>): void {
    const tag = item.tags[index];
    const yes = end.child();
    end.enter(yes);
    let place = new Reference(0);
    place.fields.push(new Member("Data", null));
    place.fields.push(new Member("a", tag));
    part(form, item.fields[index], types, move(place), end);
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

// A list or a shared object of a type that contains itself goes to the stack of the pending ends, so that a long chain
// needs no long call stack. The type system has no other field that closes such a cycle.
function pushed(form: FormEnd, slot: Type, type: TypeId): string {
    const scopes: borrow<Scopes> = form.scopes;
    const shapes: borrow<Shapes> = form.steps.shapes;
    const program: borrow<Program> = form.steps.program;
    const declared = slot.declared;
    if (declared === null) {
        return "";
    }
    const written = new Written(new Id<TypeRow>(declared), type, slot.scope);
    const list = payloadOf(program, written) ?? written;
    if (slot.variable) {
        return "";
    }
    if (identity(program, list.type) && shapes.table.generics.number(list.type) !== null) {
        const shared = ownCycle(program, shapes.table.definitions, list.type);
        return shared ? slotType(shapes, scopes, list).keyword : "";
    }
    if (!program.types.kind(list.type).same(kindList)) {
        return "";
    }
    const element = program.types.argument(list.type, 0);
    if (shapes.table.generics.number(element) === null || !ownCycle(program, shapes.table.definitions, element)) {
        return "";
    }
    const item = itemSlot(shapes, scopes, slotType(shapes, scopes, list), element);
    return `ListStep<${slotName(item)}, ${itemPolicy(shapes, item)}>`;
}

// The applications agree on the form of a field, but not on whether its value has anything to end.
function part(form: FormEnd, slot: Type, types: TypeId[], place: owned<Reference>, end: mut<Routine>): void {
    const steps: borrow<EndStack> = form.steps;
    const scopes: borrow<Scopes> = form.scopes;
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
    if (slot.variable && slot.declared === null) {
        release.slot = slot;
        release.collect = end.collecting && fails;
        end.add(move(release), line);
        return;
    }
    if (slot.declared === null) {
        stepRelease(steps, types[0], release.place, end, null);
        return;
    }
    const action = end.stepped ? pushed(form, slot, types[0]) : "";
    if (!action.isEmpty()) {
        if (!slot.optional) {
            release.action = action;
            end.add(move(release), line);
            return;
        }
        let inside = location(release.place);
        inside.fields.push(new Member("Leave()", null));
        let held = location(release.place);
        held.fields.push(new Member("HasValue", null));
        release = new ReleaseValue(move(inside), null, "");
        release.action = action;
        const yes = end.child();
        end.enter(yes);
        end.add(move(release), line);
        end.leave();
        const at = end.expressions.len();
        end.expressions.push(move(held));
        end.expressionTypes.push(end.result);
        end.add(new If(at, yes, null), line);
        return;
    }
    release.collect = end.collecting && fails;
    if (carrier !== null && carrierUnsafeCell.same(carrier.kind)) {
        release.retireWith = elementEnd(steps.shapes, itemSlot(steps.shapes, scopes, slot, carrier.element));
    } else {
        release.slot = slot;
    }
    end.add(move(release), line);
}
