import type { BodyRows } from "@core/bodies/body";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { Id } from "@base/identity/id";
import type { Slot } from "@core/storage/slot";
import type { Reference } from "../tree/expression.js";
import { Type } from "../tree/type.js";
import { kindSlice, kindCallable, kindInterface } from "@types/domains/domains";
import { scalarName } from "./shape.js";
import { tagged } from "./union.js";

export function loan(program: Program, id: TypeId, read: boolean): boolean {
    return read && tagged(program, id);
}

// A borrowed binding already identifies its payload. Returning an address
// to the temporary descriptor would outlive the callee's activation.
export function carried(program: Program, type: TypeId, read: boolean): boolean {
    const kind = program.types.kind(type);
    return kind.same(kindSlice) || (read && (kind.same(kindCallable) || kind.same(kindInterface) || scalarName(kind) !== null));
}

export function resultType(type: Type, read: boolean, ownedResult: boolean): Type {
    if (read && type.union) return new Type("UnionLoan");
    let result = type;
    result.borrowed = read && type.keyword === "Binding";
    result.address = !(read && type.scalar) && !result.borrowed && !type.view && !ownedResult;
    return result;
}

// The saved value of a read loan already contains the address.
export function lend(rows: BodyRows, value: Reference): boolean {
    if (value.descriptor) return false;
    if (value.constant || value.fields.count !== 0) return true;
    return !rows.slots.at(new Id<Slot>(value.slot)).content.read();
}
