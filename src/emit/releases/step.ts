import { type Shapes, separate } from "../../layout/size.js";
import { kindCallable, kindInterface } from "@types/domains/domains";
import { clrHandle, fieldAt, fieldRun, ownStruct, platformOwner } from "../../layout/class.js";
import { tagged } from "../../layout/union.js";
import type { Releasing } from "@program/targets/releasing";
import { wide, nativeBlock, storage } from "../../layout/shape.js";
import { ArmPart, type Field, type Cleanup, FieldPart } from "@core/storage/layout";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { armTag } from "../../layout/union.js";
import { ArmTest, Member, Reference } from "../../tree/expression.js";
import type { Routine } from "../../tree/routine.js";
import { End, If, ReleaseValue } from "../../tree/statement.js";

function location(source: Reference): Reference {
    let result = new Reference(source.slot);
    for (const member of source.fields) result.fields.add(member);
    return move(result);
}

export class Steps {
    readonly shapes: borrow<Shapes, shapes>;
    readonly program: borrow<Program, shapes>;
    readonly releasing: borrow<Releasing, releasing>;
    constructor(shapes: Shapes, releasing: Releasing) {
        this.shapes = shapes;
        this.program = shapes.program;
        this.releasing = releasing;
    }
}

// The branch for a tagged arm does not materialize any inactive field.
function arm(steps: Steps, type: TypeId, place: Reference, routine: mut<Routine>, group: uint32 | null): void {
    const armIndex = armTag(steps.program, type);
    let active = new ArmTest(location(place));
    active.tags.add(armIndex);
    routine.statements.add(new If(move(active)));
    let child = location(place);
    child.fields.add(new Member("Data", null));
    child.fields.add(new Member("a", armIndex));
    stepRelease(steps, type, child, routine, group);
    routine.statements.add(new End());
}

export function stepRelease(steps: Steps, type: TypeId, place: Reference, routine: mut<Routine>, group: uint32 | null): void {
    const releasing: borrow<Releasing> = steps.releasing;
    const target = releasing.group(type);
    if (target === null) {
        expand(steps, type, place, routine);
        return;
    }
    let call = new ReleaseValue(location(place), null, false);
    call.binding = steps.program.types.kind(type).same(kindInterface) || steps.program.types.kind(type).same(kindCallable);
    call.group = type.position;
    call.push = group !== null && target === group;
    call.collect = !call.push && routine.collecting && releasing.throws(type);
    routine.statements.add(move(call));
}

// Inline the immediate parts once. Only an edge within the same group
// can put a child on the current work stack.
export function expand(steps: Steps, type: TypeId, place: Reference, routine: mut<Routine>): void {
    const program: borrow<Program> = steps.program;
    const releasing: borrow<Releasing> = steps.releasing;
    const group = releasing.group(type);
    if (wide(steps.shapes, type) || clrHandle(program, type) || nativeBlock(program.types.kind(type)) || platformOwner(program, type)) {
        let end = new ReleaseValue(location(place), null, true);
        end.collect = routine.collecting && releasing.throws(type);
        routine.statements.add(move(end));
        return;
    }
    const cleanup: borrow<Cleanup | null> = program.rows.cleanup(type);
    const free = storage(steps.shapes, type);
    if (cleanup !== null) {
        const hook = cleanup.hook;
        if (hook !== null) {
            let invoke = new ReleaseValue(location(place), hook.position, false);
            invoke.collect = routine.collecting && releasing.hookThrows(type);
            routine.statements.add(move(invoke));
        }
        for (let i: uint32 = 0; i < cleanup.parts.count; i += 1) {
            const part = program.rows.parts.at(program.rows.pool.at(cleanup.parts, i));
            if (is<FieldPart>(part)) {
                let child = location(place);
                if (program.rows.shared(type)) child.fields.add(new Member("object", type.position));
                child.fields.add(new Member("f", part.position));
                stepRelease(steps, part.type, child, routine, group);
            } else if (is<ArmPart>(part)) arm(steps, part.type, place, routine, group);
            else throw new Error("Missing cleanup layout");
        }
    }
    if (cleanup !== null || group !== null || !separate(steps.shapes, type)) physicalParts(steps, type, place, routine);
    if (free) routine.statements.add(new ReleaseValue(location(place), null, true));
}

// Shared cleanup rows omit parts whose only cost is physical storage.
// Their owned edges come from the same layouts, never from slot liveness.
function physicalParts(steps: Steps, type: TypeId, place: Reference, routine: mut<Routine>): void {
    const program: borrow<Program> = steps.program;
    const releasing: borrow<Releasing> = steps.releasing;
    const group = releasing.group(type);
    if (tagged(program, type)) {
        for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
            const child = program.types.member(type, i);
            if (program.rows.cleanup(child) === null && releasing.has(child)) arm(steps, child, place, routine, group);
        }
    } else if (ownStruct(program, type)) {
        let i = fieldRun(program, type).count;
        while (i !== 0) {
            i -= 1;
            const field: borrow<Field> = fieldAt(program, type, i);
            if (!field.content.owned() || program.rows.cleanup(field.type) !== null || !releasing.has(field.type)) continue;
            let child = location(place);
            if (program.rows.shared(type)) child.fields.add(new Member("object", type.position));
            child.fields.add(new Member("f", i));
            stepRelease(steps, field.type, child, routine, group);
        }
    }
}
