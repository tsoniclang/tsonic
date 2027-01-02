import { zeros } from "@base/identity/uint32-vector";
import type { Definitions } from "@program/targets/definitions";
import type { Type } from "../tree/type.js";
import type { Generics } from "./generic/classes.js";
import type { Shapes } from "./size.js";
import type { TypeNames } from "@program/types/public-names";
import { Id } from "@base/identity/id";
import type { TypeRow } from "@types/rows/type-rows";
import { distinct, identifierKey, initial } from "../tree/item.js";
import { clrHandle, opaqueValue, scalarName, storedHandle } from "./class.js";
import { valueName } from "./platform.js";
import { optionalPayload } from "@program/types/type-contents";
import type { Program } from "@program/rows/program";
import { kindAbsence, kindUnion, kindString } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";

export function absence(program: Program, type: TypeId): boolean {
    return program.types.kind(type).same(kindAbsence);
}

export function tagged(program: Program, type: TypeId): boolean {
    return program.types.kind(type).same(kindUnion);
}

// A union and the same union with null have one struct: the tag of null is always zero.
export function sameStruct(program: Program, first: TypeId, second: TypeId): boolean {
    return program.types.withoutAbsence(first).same(program.types.withoutAbsence(second));
}

// Whether null is an alternative. The union without it need not be a type of the program.
export function withAbsence(program: Program, type: TypeId): boolean {
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        if (absence(program, program.types.member(type, i))) {
            return true;
        }
    }
    return false;
}

// The number of an alternative. All applications of a generic class have one, since one struct stands for all
// applications of Kind<T> = One<T> | Two<T>. In One<int32> | One<string> each of the two has its own.
export function armTag(program: Program, generics: Generics, union: TypeId, arm: TypeId): uint32 {
    if (absence(program, arm)) {
        return 0;
    }
    const form = generics.number(arm);
    if (form === null) {
        return arm.position + 1;
    }
    let count: uint32 = 0;
    for (let i: uint32 = 0; tagged(program, union) && i < program.types.memberCount(union); i += 1) {
        if ((generics.number(program.types.member(union, i)) ?? generics.count()) === form) {
            count += 1;
        }
    }
    return (count > 1 ? arm : generics.at(form).type).position + 1;
}

// The same for a value: its struct, or the union that it was lent from, can have more alternatives than its type here.
export function storedTag(shapes: Shapes, native: Type, union: TypeId, arm: TypeId): uint32 {
    const product = native.product;
    const generics: borrow<Generics> = shapes.table.generics;
    if (product === null || (!native.union && !native.unionLoan)) {
        return armTag(shapes.program, generics, union, arm);
    }
    const closed = shapes.program.types.count();
    const type = product < closed ? new Id<TypeRow>(product) : generics.at(product - closed).type;
    return armTag(shapes.program, generics, type, arm);
}

export function nullablePayload(program: Program, type: TypeId): TypeId | null {
    const part = optionalPayload(program, type);
    if (part === null) {
        return null;
    }
    const kind = program.types.kind(part);
    return kind.same(kindString) ||
        scalarName(kind) !== null ||
        clrHandle(program, part) ||
        storedHandle(program, part) ||
        opaqueValue(program, part)
        ? part
        : null;
}

function bounded(text: string): string {
    let name = "";
    let count: uint32 = 0;
    for (const symbol of text) {
        if (count === 96) {
            break;
        }
        name += fromCode(symbol.code) ?? "_";
        count += 1;
    }
    return name;
}

export function carrierName(definitions: Definitions, type: TypeId): string {
    return bounded(definitions.unionName(type));
}

export function payloadNames(
    program: Program,
    generics: Generics,
    names: TypeNames,
    products: TypeId[],
    forms: Map<uint32, string>,
): Map<uint32, string> {
    let fields = new Map<uint32, string>();
    let taken = new Set<string>();
    // By type: the number of the alternative that it stands for, or zero.
    let members = zeros(program.types.count());
    for (const product of products) {
        if (!tagged(program, product)) {
            continue;
        }
        for (let i: uint32 = 0; i < program.types.memberCount(product); i += 1) {
            const arm = program.types.member(product, i);
            if (!absence(program, arm)) {
                const number = armTag(program, generics, product, arm);
                members.replace(number - 1, number);
            }
        }
    }
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        if (members.at(i) !== 0) {
            const arm = new Id<TypeRow>(i);
            const stem = valueName(bounded(initial(forms.get(i) ?? names.type(arm), false)));
            const name = distinct(identifierKey(stem), taken);
            fields.set(members.at(i), valueName(name));
        }
    }
    return move(fields);
}
