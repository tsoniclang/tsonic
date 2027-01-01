// Which generic declarations contain themselves: class Node<T> { value: T; next: Node<T> | null; }. A cycle that only
// closes through a parameter, such as a Scope in the Map<string, Scope> of a Scope, belongs to the argument.
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import { kindArray, kindList, kindUnion } from "@types/domains/domains";
import { Variable, type TypeId } from "@types/rows/type-rows";
import { openArm, openField } from "../../layout/application.js";
import { fieldAt, fieldRun, ownStruct } from "../../layout/class.js";
import { payloadOf } from "../../layout/generic/policies.js";
import { Written } from "../../layout/scopes.js";

export function ownCycle(program: Program, definitions: Definitions, type: TypeId): boolean {
    let seen = new Set<uint32>();
    let todo = parts(program, definitions, new Written(null, type, 0));
    for (let at: uint32 = 0; at < todo.len(); at += 1) {
        const part = todo[at];
        const declared = part.declared;
        if (declared !== null && is<Variable>(program.types.at(declared).shape)) {
            continue;
        }
        if (part.type.same(type)) {
            return true;
        }
        if (seen.insert(part.type.position)) {
            for (const child of parts(program, definitions, part)) {
                todo.push(child);
            }
        }
    }
    return false;
}

// What a value of this type contains and ends. The declared types are those of its own declaration.
function parts(program: Program, definitions: Definitions, written: Written): Written[] {
    let result: Written[] = [];
    const type = written.type;
    const payload = payloadOf(program, written);
    if (payload !== null) {
        result.push(payload);
        return move(result);
    }
    const kind = program.types.kind(type);
    if (kind.same(kindUnion)) {
        for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
            const arm = program.types.member(type, i);
            result.push(new Written(openArm(program, definitions, type, arm), arm, 0));
        }
    } else if (kind.same(kindList) || kind.same(kindArray)) {
        const declared = written.declared;
        const open =
            declared !== null && program.types.kind(declared).same(kind) ? program.types.argument(declared, 0) : null;
        result.push(new Written(open, program.types.argument(type, 0), 0));
    } else if (ownStruct(program, type)) {
        for (let i: uint32 = 0; i < fieldRun(program, type).count; i += 1) {
            const field = fieldAt(program, type, i);
            if (field.content.owned()) {
                result.push(new Written(openField(program, definitions, type, i), field.type, 0));
            }
        }
    }
    return move(result);
}
