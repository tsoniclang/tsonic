import { Id } from "@base/identity/id";
import { zeros } from "@base/identity/uint32-vector";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { TypeNames } from "@program/types/public-names";
import { optionalPayload } from "@program/types/type-contents";
import { kindAbsence, kindString, kindUnion } from "@types/domains/domains";
import { type TypeId, type TypeRow, Variable } from "@types/rows/type-rows";
import { distinct, identifierKey, initial } from "../tree/item.js";
import type { Type } from "../tree/type.js";
import { clrHandle, opaqueValue, scalarName, storedHandle } from "./class.js";
import type { Generics } from "./generic/classes.js";
import { valueName } from "./platform.js";
import type { Shapes } from "./size.js";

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

// The number of an alternative. The struct of Kind<T> = One<T> | T has the numbers of its declaration, so that one body can
// test them. All applications of a generic class have one number, and in One<int32> | One<string> each has its own.
export function armTag(program: Program, generics: Generics, union: TypeId, arm: TypeId): uint32 {
    if (absence(program, arm)) {
        return 0;
    }
    return memberTag(program, generics, generics.pattern(union), generics.arm(union, arm));
}

// The same for an alternative as the declaration writes it.
export function memberTag(program: Program, generics: Generics, owner: TypeId, member: TypeId): uint32 {
    const form = generics.number(member);
    if (form === null) {
        return member.position + 1;
    }
    let count: uint32 = 0;
    for (let i: uint32 = 0; tagged(program, owner) && i < program.types.memberCount(owner); i += 1) {
        if ((generics.number(program.types.member(owner, i)) ?? generics.count()) === form) {
            count += 1;
        }
    }
    return (count > 1 ? member : generics.at(form).type).position + 1;
}

// The same for a value: its struct, or the union that it was lent from, can have more alternatives than its type here.
export function storedTag(shapes: Shapes, native: Type, union: TypeId, arm: TypeId): uint32 {
    const product = native.product;
    const generics: borrow<Generics> = shapes.table.generics;
    if (product === null || (!native.union && !native.unionLoan)) {
        return armTag(shapes.program, generics, union, arm);
    }
    const closed = shapes.program.types.count();
    if (product === generics.product(union)) {
        return armTag(shapes.program, generics, union, arm);
    }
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

// The alternative of a declaration can have parameters: T, Ok<T>, T[].
function armName(program: Program, generics: Generics, names: TypeNames, arm: TypeId): string {
    if (!program.types.open(arm)) {
        return names.type(arm);
    }
    const form = generics.form(arm);
    if (form !== null) {
        return form.stem;
    }
    return is<Variable>(program.types.at(arm).shape) ? (program.parameterName(arm) ?? "Item") : "Items";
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
            const stem = valueName(bounded(initial(forms.get(i) ?? armName(program, generics, names, arm), false)));
            const name = distinct(identifierKey(stem), taken);
            fields.set(members.at(i), valueName(name));
        }
    }
    return move(fields);
}
