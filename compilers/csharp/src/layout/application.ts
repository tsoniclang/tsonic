import type { ImplicitlyCopyable } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import { carrierBlock, carrierUnsafeCell, type Carrier } from "@types/rows/carrier";
import { ClassType, Variable, type TypeId } from "@types/rows/type-rows";
import { kindRecord, kindUnion } from "@types/domains/domains";
import { optionalPayload } from "@program/types/type-contents";
import { carrierType, Element } from "./carrier.js";
import { fieldRun, ownStruct } from "./class.js";
import { argumentAt, shapeArgument, shapeOf, Written } from "./scopes.js";

// One parameter of a declaration with what it stands for here.
export class Argument implements ImplicitlyCopyable {
    readonly declaration: uint32;
    readonly position: uint32;
    readonly actual: Written;

    constructor(declaration: uint32, position: uint32, actual: Written) {
        this.declaration = declaration;
        this.position = position;
        this.actual = actual;
    }
}

// Whether one native struct stands for all applications of the declaration that this type applies.
export function generic(program: Program, definitions: Definitions, type: TypeId): boolean {
    if (program.types.open(type)) {
        return false;
    }
    if (is<ClassType>(program.types.at(type).shape)) {
        return program.types.argumentCount(type) !== 0 && ownStruct(program, type) && program.packed(type) === null;
    }
    const kind = program.types.kind(type);
    if (!kind.same(kindRecord) && (!kind.same(kindUnion) || optionalPayload(program, type) !== null)) {
        return false;
    }
    const shape = shapeOf(program, definitions, type);
    return shape !== null && rowCount(shape.parameters) !== 0 && shape.argument(type, 0) !== null;
}

// The arguments of an application: a class, a record of a generic alias or a union with parameters.
export function argumentsOf(program: Program, definitions: Definitions, owner: Written): Argument[] {
    let result: Argument[] = [];
    if (!generic(program, definitions, owner.type)) {
        return move(result);
    }
    const shape = program.types.at(owner.type).shape;
    if (is<ClassType>(shape)) {
        const declaration = shape.declaration.position;
        for (let i: uint32 = 0; i < program.types.argumentCount(owner.type); i += 1) {
            result.push(new Argument(declaration, i, argumentAt(program, owner, i)));
        }
        return move(result);
    }
    const pattern = shapeOf(program, definitions, owner.type);
    if (pattern === null) {
        throw new Error("Missing the declaration of an application");
    }
    for (let i: uint32 = 0; i < rowCount(pattern.parameters); i += 1) {
        const binder = program.types.at(rowAt(pattern.parameters, i).type).shape;
        if (!is<Variable>(binder)) {
            throw new Error("Expected a parameter of a shape");
        }
        const actual = shapeArgument(pattern, owner, i);
        result.push(new Argument(binder.declaration.position, binder.position, actual));
    }
    return move(result);
}

// The one number of the declaration: the class itself, or the open form of a record or union.
export function formKey(program: Program, definitions: Definitions, type: TypeId): uint32 {
    if (is<ClassType>(program.types.at(type).shape)) {
        return program.types.nominalOwner(type).position;
    }
    const pattern = shapeOf(program, definitions, type);
    if (pattern === null) {
        throw new Error("Missing the declaration of an application");
    }
    return program.types.count() + pattern.pattern.position;
}

// The native container around an element: Block<Row<K, V>>. An atomic word depends on the closed element.
export function container(program: Program, type: TypeId | null): Carrier | null {
    const carrier = type === null ? null : program.types.carrier(type);
    return carrier !== null && (carrier.kind.same(carrierBlock) || carrier.kind.same(carrierUnsafeCell))
        ? carrier
        : null;
}

export function containerName(program: Program, carrier: Carrier, element: string): string {
    const kind = program.types.kind(carrier.element);
    return carrierType(carrier, new Element(carrier.element, kind, element, false, false));
}

// The type of a field as its class or the alias of its record writes it.
export function openField(program: Program, definitions: Definitions, type: TypeId, position: uint32): TypeId | null {
    const field = program.field(program.at(fieldRun(program, type), position));
    if (field.declared !== null) {
        return field.declared;
    }
    const source = definitions.record(type);
    return source === null ? null : program.types.argument(source.pattern, position);
}

// The type of an alternative as the alias of its union writes it.
export function openArm(program: Program, definitions: Definitions, union: TypeId, arm: TypeId): TypeId | null {
    const source = definitions.union(union);
    return source === null ? null : definitions.arm(source.pattern, arm);
}
