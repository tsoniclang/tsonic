// The declarations behind the types: a class with parameters, and the alias of a record or union. C# has one struct for each.
import type { ImplicitlyCopyable } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { DeclarationId } from "@names/declarations/declaration";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { SharedShape } from "@program/targets/families";
import { optionalPayload } from "@program/types/type-contents";
import { kindRecord, kindUnion } from "@types/domains/domains";
import { ClassType, ConstructorType, StaticValue, type TypeId, Variable } from "@types/rows/type-rows";

// One parameter of a declaration with what it stands for in a type.
export class Argument implements ImplicitlyCopyable {
    readonly formal: TypeId;
    readonly declaration: uint32;
    readonly position: uint32;
    readonly actual: TypeId;

    constructor(formal: TypeId, declaration: uint32, position: uint32, actual: TypeId) {
        this.formal = formal;
        this.declaration = declaration;
        this.position = position;
        this.actual = actual;
    }
}

// The record or union of the source that a type comes from.
export function shapeOf(program: Program, source: Definitions, type: TypeId): origins<SharedShape | null, source> {
    const kind = program.types.kind(type);
    return kind.same(kindRecord) || (kind.same(kindUnion) && optionalPayload(program, type) === null)
        ? kind.same(kindRecord)
            ? source.record(type)
            : source.union(type)
        : null;
}

// A class of the program with parameters that C# stores as a struct.
function declaredClass(program: Program, type: TypeId): boolean {
    const form = program.classForm(type);
    return (
        form !== null &&
        form.external === null &&
        form.category === null &&
        !form.device &&
        program.types.argumentCount(type) !== 0 &&
        program.packed(type) === null
    );
}

// Whether one native struct stands for all applications of the declaration that this type applies.
export function generic(program: Program, source: Definitions, type: TypeId): boolean {
    if (is<ClassType>(program.types.at(type).shape)) {
        return declaredClass(program, type);
    }
    const shape = shapeOf(program, source, type);
    return shape !== null && rowCount(shape.parameters) !== 0;
}

// Whether the program stores values of the type. One that is only named has no fields.
export function laidOut(program: Program, type: TypeId): boolean {
    return !program.types.open(type) && (program.types.kind(type).same(kindUnion) || program.fieldsOf(type) !== null);
}

// The declaration whose parameters a type applies: its class, or the alias of a record or union. Null for a type without
// one, such as { key: K, value: V } in a function.
export function typeOwner(program: Program, source: Definitions, type: TypeId): DeclarationId | null {
    if (is<ClassType>(program.types.at(type).shape)) {
        return declaredClass(program, type) ? program.types.nominalOwner(type) : null;
    }
    const shape = shapeOf(program, source, type);
    if (shape === null || shape.name === null || rowCount(shape.parameters) === 0) {
        return null;
    }
    const binder = program.types.at(rowAt(shape.parameters, 0).type).shape;
    return is<Variable>(binder) ? binder.declaration : null;
}

// The one number of the declaration: the class itself, or the open form of a record or union.
export function formKey(program: Program, source: Definitions, type: TypeId): uint32 {
    if (is<ClassType>(program.types.at(type).shape)) {
        return program.types.nominalOwner(type).position;
    }
    const shape = shapeOf(program, source, type);
    if (shape === null) {
        throw new Error("Missing the declaration of an application");
    }
    return program.types.count() + shape.pattern.position;
}

// The arguments of an application: a class, a record of a generic alias or a union with parameters.
export function argumentsOf(program: Program, source: Definitions, type: TypeId): Argument[] {
    let result: Argument[] = [];
    if (!generic(program, source, type)) {
        return move(result);
    }
    if (is<ClassType>(program.types.at(type).shape)) {
        const formals = source.formals(type);
        for (let i: uint32 = 0; i < rowCount(formals); i += 1) {
            result.push(argument(program, rowAt(formals, i).type, program.types.argument(type, i)));
        }
        return move(result);
    }
    const shape = shapeOf(program, source, type);
    if (shape === null) {
        throw new Error("Missing the declaration of an application");
    }
    for (let i: uint32 = 0; i < rowCount(shape.parameters); i += 1) {
        const actual = shape.argument(type, i);
        if (actual === null) {
            throw new Error("Missing an argument of a shape");
        }
        result.push(argument(program, rowAt(shape.parameters, i).type, actual));
    }
    return move(result);
}

function argument(program: Program, formal: TypeId, actual: TypeId): Argument {
    const binder = program.types.at(formal).shape;
    if (!is<Variable>(binder)) {
        throw new Error("Expected a parameter");
    }
    return new Argument(formal, binder.declaration.position, binder.position, actual);
}

// The type of a field as its class or the alias of its record writes it. The same type for a declaration without parameters.
export function openField(program: Program, source: Definitions, type: TypeId, position: uint32): TypeId {
    if (is<ClassType>(program.types.at(type).shape)) {
        return rowAt(source.fields(program.types.nominalOwner(type)), position).type;
    }
    const shape = shapeOf(program, source, type);
    return program.types.argument(shape === null ? type : shape.pattern, position);
}

// The type of an alternative as the alias of its union writes it.
export function openArm(program: Program, source: Definitions, union: TypeId, arm: TypeId): TypeId {
    const shape = shapeOf(program, source, union);
    return shape === null ? arm : (source.arm(shape.pattern, union, arm) ?? arm);
}

// C# has parameters for types only. A number has a struct that holds it, and a type function has no C# form.
export function typed(program: Program, actual: TypeId): boolean {
    return !is<StaticValue | ConstructorType>(program.types.at(actual).shape);
}
