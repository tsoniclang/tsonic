import { genericClass } from "../../layout/generic.js";
import { Id } from "@base/identity/id";
import type { InstanceKey } from "@core/storage/key";
import { type borrow, is, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Definitions } from "@program/targets/definitions";
import { ClassType, type TypeId, Variable } from "@types/rows/type-rows";
import { shaped, tagged } from "../../layout/union.js";
import type { Link } from "../frame/link.js";

// Follow declaration positions. A fixed type may coincide with the first
// substitution of a type variable, as may two unrelated substitutions.
export function variablePosition(link: Link, source: TypeId, owner: TypeId | null): uint32 | null {
    const shape = link.program.types.at(source).shape;
    if (!is<Variable>(shape) || shape.asked) {
        return null;
    }
    const subject = owner === null ? null : link.program.types.at(owner).shape;
    const beside = owner !== null && !(is<ClassType>(subject) && subject.declaration.same(shape.declaration));
    return beside && owner !== null ? link.program.types.argumentCount(owner) + shape.position : shape.position;
}

// The number of the parameter that the source names in the function or the struct. A body in a struct has those of the
// struct alone.
function variableIndex(
    link: Link,
    source: TypeId,
    owner: TypeId | null,
    routine: Id<InstanceKey> | null,
    body: Id<InstanceKey> | null,
): uint32 | null {
    if (owner !== null && shaped(link.program, owner)) {
        return link.names.families.shapeVariable(owner, source);
    }
    const own = variablePosition(link, source, owner);
    if (own === null) {
        return null;
    }
    const beside = owner !== null && own >= link.program.types.argumentCount(owner);
    const alias = beside && body !== null ? link.names.families.alias(link.program, link.layout, body, own) : null;
    return routine === null && beside && alias === null
        ? null
        : link.names.families.variable(owner, routine, alias ?? own);
}

// The name that the struct of this type gives a parameter: V in struct Row[K, V]. Null if the source is no parameter.
export function parameterWord(link: Link, type: TypeId, source: TypeId): string | null {
    const definitions: borrow<Definitions> = link.names.families.source;
    const shape = link.program.types.at(source).shape;
    const record = definitions.record(type);
    if (record !== null) {
        for (let i: uint32 = 0; i < rowCount(record.parameters); i += 1) {
            const row = rowAt(record.parameters, i);
            if (row.type.same(source)) {
                const word = row.name;
                return word === null ? null : link.names.spelling.type(word);
            }
        }
        return null;
    }
    if (!is<Variable>(shape) || !genericClass(link.program, type)) {
        return null;
    }
    const word = rowAt(definitions.formals(type), shape.position).name;
    return word === null ? null : link.names.spelling.type(word);
}

// The same for the body that is written.
export function parameterIndex(link: Link, source: TypeId): uint32 | null {
    const routine = link.genericRoutine;
    return variableIndex(link, source, link.genericOwner, routine, routine ?? link.memberRoutine);
}

// Whether an input or a result of this function shows a value of one of its own parameters: ReadOf[K, o].
export function variableLoan(link: Link, id: Id<InstanceKey>, source: TypeId | null): boolean {
    if (source === null || !link.program.types.at(source).open) {
        return false;
    }
    const owner = link.program.instance(id).application.owner;
    const member = owner !== null && link.names.families.member(id);
    return (
        (member || link.names.families.routine(id)) &&
        variableIndex(link, source, owner, member ? null : id, id) !== null
    );
}

// Whether the source is a parameter of the class or function that is written.
export function parameterType(link: Link, source: TypeId | null): boolean {
    const owner = link.genericOwner;
    return (
        link.variables !== null &&
        !link.inDevice() &&
        source !== null &&
        link.program.types.at(source).open &&
        (owner === null || !tagged(link.program, owner)) &&
        parameterIndex(link, source) !== null
    );
}
