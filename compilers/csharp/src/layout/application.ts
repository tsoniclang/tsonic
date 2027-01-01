import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import { SharedShape } from "@program/targets/families";
import { kindRecord } from "@types/domains/domains";
import { ClassType, Variable, type TypeId } from "@types/rows/type-rows";
import { carrierBlock, carrierUnsafeCell, type Carrier } from "@types/rows/carrier";
import { carrierType, Element } from "./carrier.js";
import { fieldRun } from "./class.js";

// The generic declaration that a type applies, with one argument for each of its parameters.
export class Application {
    readonly declaration: uint32;
    readonly actuals: TypeId[];

    constructor(declaration: uint32, actuals: owned<TypeId[]>) {
        this.declaration = declaration;
        this.actuals = move(actuals);
    }
}

// A record applies the alias that names it: { key: string; value: uint32 } is Row<string, uint32>.
function recordOf(program: Program, shape: SharedShape, type: TypeId): Application | null {
    if (shape.name === null || rowCount(shape.parameters) === 0) {
        return null;
    }
    const first = program.types.at(rowAt(shape.parameters, 0).type).shape;
    if (!is<Variable>(first)) {
        return null;
    }
    let actuals: TypeId[] = [];
    for (let i: uint32 = 0; i < rowCount(shape.parameters); i += 1) {
        const actual = shape.argument(type, i);
        if (actual === null) {
            return null;
        }
        actuals.push(actual);
    }
    return new Application(first.declaration.position, move(actuals));
}

export function applicationOf(program: Program, definitions: Definitions, type: TypeId): Application | null {
    const shape = program.types.at(type).shape;
    if (is<ClassType>(shape)) {
        let actuals: TypeId[] = [];
        for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
            actuals.push(program.types.argument(type, i));
        }
        return new Application(shape.declaration.position, move(actuals));
    }
    if (!program.types.kind(type).same(kindRecord)) {
        return null;
    }
    if (program.types.open(type)) {
        return recordOf(program, new SharedShape(program, type), type);
    }
    const source = definitions.record(type);
    return source === null ? null : recordOf(program, source, type);
}

// The native container around an element: Block<Row<K, V>>. An atomic word depends on the closed element.
export function container(program: Program, type: TypeId | null): Carrier | null {
    const carrier = type === null ? null : program.types.carrier(type);
    return carrier !== null && (carrier.kind.same(carrierBlock) || carrier.kind.same(carrierUnsafeCell))
        ? carrier
        : null;
}

// Empty for a fixed element, null for an element without a name.
export function containerName(program: Program, carrier: Carrier, element: string | null): string | null {
    if (element === null || element.isEmpty()) {
        return element;
    }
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
