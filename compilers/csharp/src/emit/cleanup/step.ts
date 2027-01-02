import type { ImplicitlyCopyable } from "@platform/core";
import { blockKind, nativeBlock, wide } from "../../layout/backing.js";
import { optionalPayload } from "@program/types/type-contents";
import { carrierBlock, carrierUnsafeCell } from "@types/rows/carrier";
import { fieldMember } from "../../tree/expression.js";
import { type Shapes, separate } from "../../layout/size.js";
import { kindCallable, kindInterface, kindList } from "@types/domains/domains";
import { identity, fieldAt, fieldRun, ownStruct, platformOwner } from "../../layout/class.js";
import { tagged } from "../../layout/union.js";
import type { Releasing } from "@program/targets/releasing";
import { storedInput } from "../../layout/loan.js";
import { storage } from "../../layout/shape.js";
import { armType } from "../../layout/typing.js";
import { ArmPart, type Field, Cleanup, FieldPart, PayloadPart } from "@core/storage/layout";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { armTag } from "../../layout/union.js";
import { ArmTest, Member, Reference } from "../../tree/expression.js";
import type { Type } from "../../tree/type.js";
import type { Routine } from "../../tree/routine.js";
import { ReleaseValue, Line, If } from "../../tree/statement.js";

export function location(source: Reference): Reference {
    let result = new Reference(source.slot);
    for (const member of source.fields) {
        result.fields.push(member);
    }
    return move(result);
}

export class EndStack {
    readonly shapes: borrow<Shapes, shapes>;
    readonly program: borrow<Program, shapes>;
    readonly releasing: borrow<Releasing, releasing>;
    constructor(shapes: Shapes, releasing: Releasing) {
        this.shapes = shapes;
        this.program = shapes.program;
        this.releasing = releasing;
    }
}

// An alternative of a union that has an end.
class EndedArm implements ImplicitlyCopyable {
    readonly union: TypeId;
    readonly type: TypeId;

    constructor(union: TypeId, type: TypeId) {
        this.union = union;
        this.type = type;
    }
}

// The branch for a tagged arm does not materialize any inactive field.
function arm(steps: EndStack, part: EndedArm, place: Reference, routine: mut<Routine>, group: uint32 | null): void {
    const type = part.type;
    const armIndex = armTag(steps.program, steps.shapes.table.generics, part.union, type);
    let active = new ArmTest(location(place));
    active.tags.push(armIndex);
    const yes = routine.child();
    routine.enter(yes);
    let child = location(place);
    child.fields.push(new Member("Data", null));
    child.fields.push(new Member("a", armIndex));
    stepRelease(steps, type, child, routine, group);
    routine.leave();
    const at = routine.expressions.len();
    const site = new Line("", 1, 1, true);
    routine.expressions.push(move(active));
    routine.expressionTypes.push(routine.result);
    routine.add(new If(at, yes, null), site);
}

// The value inside a Maybe<T> ends where it stands, if there is one. It leaves before, so that the end of the storage
// around it cannot end it again, also after a failure.
function present(steps: EndStack, type: TypeId, place: Reference, routine: mut<Routine>, group: uint32 | null): void {
    const yes = routine.child();
    routine.enter(yes);
    let child = location(place);
    child.fields.push(new Member("Leave()", null));
    stepRelease(steps, type, child, routine, group);
    routine.leave();
    if (routine.blocks[yes].nodes.len() === 0) {
        return;
    }
    let held = location(place);
    held.fields.push(new Member("HasValue", null));
    const at = routine.expressions.len();
    routine.expressions.push(move(held));
    routine.expressionTypes.push(routine.result);
    routine.add(new If(at, yes, null), new Line("", 1, 1, true));
}

// Whole aggregates share the same field walk as collection elements.
// A lone hook or a plain shell needs only the call itself.
function compound(steps: EndStack, type: TypeId): boolean {
    const program: borrow<Program> = steps.program;
    if (!steps.releasing.has(type)) {
        return false;
    }
    if (tagged(program, type)) {
        return true;
    }
    if (!ownStruct(program, type)) {
        return false;
    }
    const cleanup = program.cleanup(type);
    if (is<Cleanup>(cleanup)) {
        if (cleanup.parts.count !== 0) {
            return true;
        }
        if (cleanup.hook !== null && storage(steps.shapes, type)) {
            return true;
        }
    } else if (separate(steps.shapes, type)) {
        return false;
    }
    const fields = fieldRun(program, type);
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const field = fieldAt(program, type, i);
        if (field.content.owned() && steps.releasing.has(field.type)) {
            return true;
        }
    }
    return false;
}

// A list of generic structs ends each of them through its own method.
function ownGroup(steps: EndStack, type: TypeId): uint32 | null {
    const program: borrow<Program> = steps.program;
    const list = program.types.kind(type).same(kindList);
    return list && steps.shapes.table.generics.number(program.types.argument(type, 0)) !== null
        ? null
        : steps.releasing.group(type);
}

export function plainWrapper(shapes: Shapes, type: TypeId): boolean {
    const kind = shapes.program.types.kind(type);
    return (kind.same(kindCallable) || kind.same(kindInterface)) && !nativeBlock(shapes, type);
}

// The list of the runtime ends its own elements. A local has its type with the parameters of the body.
function listForm(steps: EndStack, type: TypeId, place: Reference, routine: Routine): Type | null {
    const local = !place.constant && place.fields.len() === 0 && place.slot < routine.variables.len();
    const form = local ? routine.variables[place.slot].type : armType(steps.shapes, type);
    return form.block && form.inlineStorage.isEmpty() && !form.borrowed ? form : null;
}

export function stepRelease(
    steps: EndStack,
    type: TypeId,
    place: Reference,
    routine: mut<Routine>,
    group: uint32 | null,
): void {
    const releasing: borrow<Releasing> = steps.releasing;
    if (plainWrapper(steps.shapes, type)) {
        return;
    }
    if (
        !place.constant &&
        place.fields.len() === 0 &&
        place.slot < routine.variables.len() &&
        (!routine.variables[place.slot].type.listForm.isEmpty() || routine.variables[place.slot].type.plainCollection())
    ) {
        return;
    }
    const line = new Line("", 1, 1, true);
    if (steps.shapes.table.generics.number(type) !== null) {
        const form = armType(steps.shapes, type);
        if (form.storage()) {
            let release = new ReleaseValue(location(place), null, "");
            release.slot = form;
            release.collect = routine.collecting && releasing.throws(type);
            routine.add(move(release), line);
        }
        return;
    }
    const payload = optionalPayload(steps.program, type);
    if (payload !== null && armType(steps.shapes, type).optional) {
        present(steps, payload, place, routine, group);
        return;
    }
    // Removing the last live element and freeing its raw block are
    // distinct operations. Only an element can descend into this group.
    const carrier = steps.program.types.carrier(type);
    if (carrier !== null && carrierBlock.same(carrier.kind)) {
        expand(steps, type, place, routine, false);
        return;
    }
    const target = ownGroup(steps, type);
    if (target !== null && carrier !== null && carrierUnsafeCell.same(carrier.kind)) {
        // The cell has no action of its own. Push takes and clears its only field.
        let child = location(place);
        child.fields.push(new Member("cell", null));
        stepRelease(steps, carrier.element, child, routine, group);
        return;
    }
    if (target === null && !compound(steps, type)) {
        expand(steps, type, place, routine, false);
        return;
    }
    const form = target === null ? listForm(steps, type, place, routine) : null;
    if (form !== null) {
        let release = new ReleaseValue(location(place), null, "");
        release.slot = form;
        release.collect = routine.collecting && releasing.throws(type);
        routine.add(move(release), line);
        return;
    }
    let call = new ReleaseValue(location(place), null, "");
    if (target === null) {
        call.policy = type.position;
        routine.endPolicies.push(type.position);
    } else {
        call.binding = steps.program.types.kind(type).same(kindInterface);
        call.callable = steps.program.types.kind(type).same(kindCallable);
        call.group = type.position;
        call.caller = steps.shapes.selected.facts.needsExecutorRelease(type);
        call.push = group !== null && target === group;
    }
    call.collect = !call.push && routine.collecting && releasing.throws(type);
    routine.add(move(call), new Line("", 1, 1, true));
}

// The policy will clear the receiver. Only the selected child ends can
// have work left in an inline shell with no independent storage.
function covered(steps: EndStack, type: TypeId): boolean {
    const program: borrow<Program> = steps.program;
    if (!ownStruct(program, type) || identity(program, type) || separate(steps.shapes, type)) {
        return false;
    }
    const fields = fieldRun(program, type);
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const field = program.field(program.at(fields, i));
        if (field.content.owned() && !steps.releasing.has(field.type) && storage(steps.shapes, field.type)) {
            return false;
        }
    }
    return true;
}

// Inline the immediate parts once. Only an edge within the same group
// can put a child on the current work stack.
export function expand(steps: EndStack, type: TypeId, place: Reference, routine: mut<Routine>, clears: boolean): void {
    const program: borrow<Program> = steps.program;
    const releasing: borrow<Releasing> = steps.releasing;
    const group = releasing.group(type);
    const cleanup = program.cleanup(type);
    const carrier = program.types.carrier(type);
    if (carrier !== null) {
        const item = carrier.element;
        if (carrierBlock.same(carrier.kind)) {
            let release = new ReleaseValue(location(place), null, "");
            release.block = true;
            routine.add(move(release), new Line("", 1, 1, true));
        } else if (carrierUnsafeCell.same(carrier.kind) && (releasing.has(item) || storage(steps.shapes, item))) {
            let release = new ReleaseValue(location(place), null, "");
            release.retire = item.position;
            release.collect = routine.collecting && releasing.throws(item);
            routine.endPolicies.push(item.position);
            routine.add(move(release), new Line("", 1, 1, true));
        }
        return;
    }
    const free = storage(steps.shapes, type);
    if (is<Cleanup>(cleanup)) {
        const hook = cleanup.hook;
        if (hook !== null) {
            const body = steps.shapes.selected.facts.bodies.instance(hook);
            let invoke = new ReleaseValue(location(place), body, "");
            const selected = steps.shapes.body(body);
            const formal = selected.signature.receiver;
            if (formal !== null) {
                const receiver = armType(steps.shapes, type);
                if (storedInput(steps.shapes, selected, formal, receiver)) {
                    invoke.storedReceiver = receiver;
                }
            }
            invoke.collect = routine.collecting && releasing.hookThrows(type);
            routine.add(move(invoke), new Line("", 1, 1, true));
        }
    }
    if (wide(steps.shapes, type) || nativeBlock(steps.shapes, type) || platformOwner(program, type)) {
        const kind = program.types.kind(type);
        const callable = kind.same(kindCallable);
        const binding = kind.same(kindInterface) || callable;
        let end = new ReleaseValue(location(place), null, binding ? "" : "End");
        if (binding) {
            end.binding = !callable;
            end.callable = callable;
            end.group = type.position;
            end.caller = steps.shapes.selected.facts.needsExecutorRelease(type);
        } else if (blockKind(kind)) {
            end.list = armType(steps.shapes, type);
        }
        end.collect = routine.collecting && releasing.throws(type);
        routine.add(move(end), new Line("", 1, 1, true));
        return;
    }
    if (is<Cleanup>(cleanup)) {
        for (let i: uint32 = 0; i < cleanup.parts.count; i += 1) {
            const part = program.part(program.at(cleanup.parts, i));
            if (is<FieldPart>(part)) {
                let child = location(place);
                if (identity(program, type)) {
                    child.fields.push(new Member("object", type.position));
                }
                child.fields.push(fieldMember(type.position, part.position));
                stepRelease(steps, part.type, child, routine, group);
            } else if (is<ArmPart>(part)) {
                arm(steps, new EndedArm(type, part.type), place, routine, group);
            }
            // A wrapper with any observable last-owner duty ended above.
            // A plain Shared or Mutex has no countdown or payload action.
            else if (!is<PayloadPart>(part)) {
                throw new Error("Missing cleanup layout");
            }
        }
    }
    if (is<Cleanup>(cleanup) || group !== null || !separate(steps.shapes, type)) {
        physicalParts(steps, type, place, routine);
    }
    if (free && !(clears && covered(steps, type))) {
        const method = "End" + armType(steps.shapes, type).storageSuffix;
        routine.add(new ReleaseValue(location(place), null, method), new Line("", 1, 1, true));
    }
}

// Shared cleanup rows omit parts whose only cost is physical storage.
// Their owned edges come from the same layouts, never from slot liveness.
function physicalParts(steps: EndStack, type: TypeId, place: Reference, routine: mut<Routine>): void {
    const program: borrow<Program> = steps.program;
    const releasing: borrow<Releasing> = steps.releasing;
    const group = releasing.group(type);
    if (tagged(program, type)) {
        for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
            const child = program.types.member(type, i);
            if (!is<Cleanup>(program.cleanup(child)) && releasing.has(child)) {
                arm(steps, new EndedArm(type, child), place, routine, group);
            }
        }
    } else if (ownStruct(program, type)) {
        let i = fieldRun(program, type).count;
        while (i !== 0) {
            i -= 1;
            const field: Field = fieldAt(program, type, i);
            if (!field.content.owned() || is<Cleanup>(program.cleanup(field.type)) || !releasing.has(field.type)) {
                continue;
            }
            let child = location(place);
            if (identity(program, type)) {
                child.fields.push(new Member("object", type.position));
            }
            child.fields.push(fieldMember(type.position, i));
            stepRelease(steps, field.type, child, routine, group);
        }
    }
}
