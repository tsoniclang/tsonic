import { rowAt, rowCount } from "@platform/list";
import type { BindingRef } from "@core/bodies/structure";
import {
    type Binding,
    type SelectedBody,
    type Storage,
    Task,
    SequenceBody,
    AsyncSequence,
} from "@program/targets/control/bodies";
import { type Use, Lend } from "@program/targets/control/events";
import type { ResultBinding } from "@types/rows/origins";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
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

export function lend(use: Use, binding: Binding): boolean {
    return (
        is<Lend>(use.access) &&
        (use.mode.mutable() ||
            binding.storage.addressRequired ||
            binding.storage.escapes ||
            binding.storage.storedLoan ||
            binding.storage.sharedCell)
    );
}

export function copiedInput(body: SelectedBody, input: uint32): boolean {
    for (let i: uint32 = 0; i < rowCount(body.signature.homes); i += 1) {
        if (rowAt(body.signature.homes, i).input.position === input) {
            return true;
        }
    }
    return false;
}

export function storedInput(body: SelectedBody, id: BindingRef, type: Type): boolean {
    if (copiedInput(body, id.position)) {
        return false;
    }
    const input = body.binding(id);
    const activation = is<SequenceBody | AsyncSequence>(body.form) || (is<Task>(body.form) && body.canSuspend);
    const storage: borrow<Storage> = input.storage;
    return (
        !input.mode.owned() &&
        (storage.storedLoan ||
            storage.captured ||
            storage.suspended ||
            activation ||
            (storage.escapes && body.signature.result.mode.owned())) &&
        !type.view &&
        !(
            input.mode.read() &&
            ((type.scalar && !storage.addressRequired && !storage.escapes) ||
                type.union ||
                type.borrowed ||
                type.keyword === "global::Tsonic.Runtime.Binding" ||
                type.keyword === "global::Tsonic.Runtime.UnionLoan")
        )
    );
}
