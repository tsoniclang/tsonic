import type { ResultBinding } from "@types/rows/origins";
import type { Body } from "@core/bodies/body";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { Id } from "@base/identity/id";
import type { Slot } from "@core/storage/slot";
import type { Reference } from "../tree/expression.js";
import { Type } from "../tree/type.js";
import { kindSlice, kindCallable, kindInterface } from "@types/domains/domains";
import { scalarName } from "./shape.js";
import { tagged } from "./union.js";

// Shared prepares a scalar read independently unless its result can
// refer to the parameter. Result origins number parameters after this.
export function scalarInput(type: Type, origins: ResultBinding, receiver: boolean, input: uint32): boolean {
    if (!type.scalar || (receiver && input === 0)) {
        return false;
    }
    const position: uint32 = receiver ? input - 1 : input;
    for (let i: uint32 = 0; i < origins.count(); i += 1) {
        const source = origins.at(i).parameter;
        if (source !== null && source === position) {
            return false;
        }
    }
    return true;
}

export function loan(program: Program, id: TypeId, read: boolean): boolean {
    return read && tagged(program, id);
}

// A borrowed binding already identifies its payload. Returning an address
// to the temporary descriptor would outlive the callee's activation.
export function carried(program: Program, type: TypeId, read: boolean): boolean {
    const kind = program.types.kind(type);
    return (
        kind.same(kindSlice) ||
        (read && (kind.same(kindCallable) || kind.same(kindInterface) || scalarName(kind) !== null))
    );
}

export function resultType(type: Type, read: boolean, ownedResult: boolean, native: boolean): Type {
    if (read && type.union) {
        return new Type("global::Tsonic.Runtime.UnionLoan");
    }
    let result = type;
    result.writableView = type.view && !read;
    result.borrowed = read && type.keyword === "global::Tsonic.Runtime.Binding";
    result.address = !(read && type.scalar) && !result.borrowed && !type.view && !ownedResult;
    if (result.address && !native) {
        result.refReturn = read && !type.interior ? "ref readonly " : "ref ";
    }
    return result;
}

// The saved value of a read loan already contains the address.
export function lend(rows: Body, value: Reference): boolean {
    if (value.descriptor) {
        return false;
    }
    if (value.constant || value.fields.len() !== 0) {
        return true;
    }
    return !rows.slot(new Id<Slot>(value.slot)).content.read();
}
