import { retainedVariant, nativeBlock, storage } from "../../layout/shape.js";
import { ArmPart, FieldPart } from "@core/storage/layout";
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

// The branch for a tagged arm does not materialize any inactive field.
function arm(program: Program, type: TypeId, place: Reference, routine: mut<Routine>): void {
    const tag = armTag(program, type);
    let active = new ArmTest(location(place));
    active.tags.add(tag);
    routine.statements.add(new If(move(active)));
    let child = location(place);
    child.fields.add(new Member("Data", null));
    child.fields.add(new Member("a", tag));
    stepRelease(program, type, child, routine);
    routine.statements.add(new End());
}

// The selected layout excludes recursive and suspending owners until they have their own runner.
export function stepRelease(program: Program, type: TypeId, place: Reference, routine: mut<Routine>): void {
    if (nativeBlock(program.types.kind(type)) || retainedVariant(program, type)) {
        routine.statements.add(new ReleaseValue(location(place), null, true));
        return;
    }
    const cleanup = program.rows.cleanup(type);
    const free = storage(program, type);
    if (cleanup !== null) {
        const hook = cleanup.hook;
        if (hook !== null) {
            let invoke = new ReleaseValue(location(place), hook.position, false);
            invoke.collect = routine.collecting;
            routine.statements.add(move(invoke));
        }
        for (let i: uint32 = 0; i < cleanup.parts.count; i += 1) {
            const part = program.rows.parts.at(program.rows.pool.at(cleanup.parts, i));
            if (is<FieldPart>(part)) {
                let child = location(place);
                if (program.rows.shared(type)) child.fields.add(new Member("Data", null));
                child.fields.add(new Member("f", part.position));
                stepRelease(program, part.type, child, routine);
            } else if (is<ArmPart>(part)) arm(program, part.type, place, routine);
            else throw new Error("Missing cleanup layout");
        }
    }
    if (free) routine.statements.add(new ReleaseValue(location(place), null, true));
}
