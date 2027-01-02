// Which generic declarations contain themselves: class Node<T> { value: T; next: Node<T> | null; }. A cycle that only
// closes through a parameter, such as a Scope in the Map<string, Scope> of a Scope, belongs to the argument.
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import { kindArray, kindList, kindUnion } from "@types/domains/domains";
import { ClassType, RecordType, Variable, type TypeId } from "@types/rows/type-rows";
import { rowAt, rowCount } from "@platform/list";
import { formKey, generic, openArm, openField } from "../../layout/application.js";
import { ownStruct } from "../../layout/class.js";
import { optionalPayload } from "@program/types/type-contents";

export function ownCycle(program: Program, definitions: Definitions, type: TypeId): boolean {
    const own = formKey(program, definitions, type);
    let seen = new Set<uint32>();
    let todo = parts(program, definitions, type);
    for (let at: uint32 = 0; at < todo.len(); at += 1) {
        const part = todo[at];
        if (is<Variable>(program.types.at(part).shape)) {
            continue;
        }
        if (generic(program, definitions, part) && formKey(program, definitions, part) === own) {
            return true;
        }
        if (seen.insert(part.position)) {
            for (const child of parts(program, definitions, part)) {
                todo.push(child);
            }
        }
    }
    return false;
}

// What a value of this type contains and ends, as its own declaration writes it.
function parts(program: Program, definitions: Definitions, type: TypeId): TypeId[] {
    const payload = optionalPayload(program, type);
    if (payload !== null) {
        return [payload];
    }
    let result: TypeId[] = [];
    const kind = program.types.kind(type);
    if (kind.same(kindUnion)) {
        for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
            result.push(openArm(program, definitions, type, program.types.member(type, i)));
        }
    } else if (kind.same(kindList) || kind.same(kindArray)) {
        result.push(program.types.argument(type, 0));
    } else if (ownStruct(program, type)) {
        for (const field of ownedFields(program, definitions, type)) {
            result.push(field);
        }
    }
    return move(result);
}

function ownedFields(program: Program, definitions: Definitions, type: TypeId): TypeId[] {
    let result: TypeId[] = [];
    const shape = program.types.at(type).shape;
    if (is<ClassType>(shape)) {
        const fields = definitions.fields(shape.declaration);
        for (let i: uint32 = 0; i < rowCount(fields); i += 1) {
            const field = rowAt(fields, i);
            if (field.content.owned()) {
                result.push(field.type);
            }
        }
    } else if (is<RecordType>(shape)) {
        for (let i: uint32 = 0; i < shape.names.count; i += 1) {
            if (program.types.fieldAccess(type, i).owned()) {
                result.push(openField(program, definitions, type, i));
            }
        }
    }
    return move(result);
}
