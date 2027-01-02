import { wide, backedElement } from "../layout/backing.js";
import { Cleanup } from "@core/storage/layout";
import type { Shapes } from "../layout/size.js";
import { delegateName } from "./delegate.js";
import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import {
    kindCallable,
    kindString,
    kindSlice,
    kindArray,
    kindStaticValue,
    kindList,
    kindUInt32,
} from "@types/domains/domains";
import { sequenceType } from "../layout/typing.js";
import type { Layout } from "../layout/layout.js";
import { Transport } from "../tree/binding.js";
import type { Type } from "../tree/type.js";
import { storedHandle, storedSlot } from "../layout/class.js";
import { resultType } from "../layout/loan.js";

// The frontend checks the declared bounds. Descriptor storage needs
// a physical copy and release pair at an owning handle factory.
export function unmanaged(program: Program, layout: mut<Layout>, id: TypeId): Type | null {
    const type = layout.select(program, id);
    if (
        type === null ||
        (type.storage() && !backedElement(program, id, type)) ||
        type.view ||
        type.address ||
        type.keyword === "void"
    ) {
        return null;
    }
    if (is<Cleanup>(program.cleanup(id))) {
        return null;
    }
    return type;
}

export class Arguments {
    types: string[];
    values: uint32[];
    constructor() {
        this.types = [];
        this.values = [];
    }

    method(name: string): string {
        return this.types.len() === 0 ? name : `${name}<${this.types.join(", ")}>`;
    }
}

export function argumentsOf(program: Program, layout: mut<Layout>, row: External): Arguments | null {
    let args = new Arguments();
    const actuals = row.application.actuals;
    for (let i: uint32 = 0; i < actuals.count; i += 1) {
        const id = program.at(actuals, i);
        if (program.types.kind(id).same(kindStaticValue)) {
            const value = program.types.staticValue(id);
            if (is<string>(value) || !value.kind.same(kindUInt32)) {
                return null;
            }
            args.values.push(value.bits.word3);
        } else {
            if (program.types.kind(id).same(kindCallable)) {
                const name = delegateName(program, id);
                if (name === null) {
                    return null;
                }
                args.types.push(name);
                continue;
            }
            if (program.types.kind(id).same(kindString) && row.application.owner === null) {
                args.types.push("string");
                continue;
            }
            const part = unmanaged(program, layout, id);
            if (part === null) {
                return null;
            }
            args.types.push(part.keyword);
        }
    }
    return move(args);
}

// Storage parameters follow declared value occurrences. A generic
// pointer's T remains the element descriptor even when T is an array.
export function arrayArguments(shapes: Shapes, row: External, element: TypeId | null, args: mut<Arguments>): void {
    const program: borrow<Program> = shapes.program;
    const sig = row.signature;
    for (let i: uint32 = 0; i <= sig.inputs.count; i += 1) {
        const type = i === sig.inputs.count ? sig.result : program.input(program.at(sig.inputs, i)).type;
        if (!program.types.kind(type).same(kindArray) || (element !== null && element.same(type))) {
            continue;
        }
        const array = sequenceType(shapes, type);
        if (array !== null) {
            args.types.push(
                array.inlineStorage.isEmpty() ? `global::System.Memory<${array.viewItem}>` : array.inlineStorage,
            );
        }
    }
}

export function range(program: Program, layout: mut<Layout>, id: TypeId): Transport | null {
    const kind = program.types.kind(id);
    if (!kind.same(kindSlice) && !kind.same(kindArray)) {
        return null;
    }
    const item = unmanaged(program, layout, program.types.argument(id, 0));
    const type = layout.select(program, id);
    if (item === null || type === null) {
        return null;
    }
    if (!type.inlineStorage.isEmpty()) {
        return inlineArray(type, item);
    }
    let result = new Transport(type, item, 0, `global::System.Memory<${item.keyword}>`);
    result.conversion = "Range";
    return result;
}

// A field of the source handle crosses the adapter as its physical storage
// type. The handle identifies one receiver object even when copied.
export function storedArgument(program: Program, owner: TypeId | null, id: TypeId): boolean {
    if (owner === null || !storedHandle(program, owner)) {
        return false;
    }
    for (let i: uint32 = 0; i < program.types.argumentCount(owner); i += 1) {
        if (storedSlot(program, owner, i) && program.types.argument(owner, i).same(id)) {
            return true;
        }
    }
    return false;
}

export function storedResult(program: Program, layout: mut<Layout>, row: External): Transport | null {
    const sig = row.signature;
    const item = layout.select(program, sig.result);
    if (item === null || item.view || item.stackOnly) {
        return null;
    }
    let output = resultType(item, sig.content.read(), sig.content.owned(), false);
    if (!sig.content.owned()) {
        const origins = program.types.binding(sig.origins);
        if (!sig.receiver || sig.inputs.count !== 1 || origins.count() !== 1 || origins.at(0).parameter !== null) {
            return null;
        }
        if (output.address) {
            // The provider lends the actual field, also for a read grant.
            output.refReturn = "ref ";
        } else if (!item.scalar && !output.borrowed) {
            return null;
        }
    }
    let part = new Transport(output, item, 0, item.keyword);
    part.conversion = "Descriptor";
    return move(part);
}

export function storedInput(program: Program, layout: mut<Layout>, id: TypeId, access: PassingMode): Transport | null {
    const item = layout.select(program, id);
    if (item === null || item.view || item.stackOnly || !access.owned()) {
        return null;
    }
    let part = new Transport(item, item, 0, item.keyword);
    part.conversion = item.storage() ? "Transfer" : "Descriptor";
    return move(part);
}

export function direct(program: Program, layout: mut<Layout>, id: TypeId, access: PassingMode): Transport | null {
    const item = wide(layout.shapes, id) ? layout.select(program, id) : unmanaged(program, layout, id);
    if (item === null || access.mutable()) {
        return null;
    }
    let part = new Transport(item, item, 0, item.keyword);
    if (item.block) {
        part.conversion = "Descriptor";
    }
    if (access.read()) {
        part.mode = "in ";
    }
    return part;
}

function inlineArray(type: Type, item: Type): Transport {
    let result = new Transport(type, item, 0, type.inlineStorage);
    result.conversion = "Inline";
    return result;
}

export function bufferResult(program: Program, layout: mut<Layout>, id: TypeId): Transport | null {
    const kind = program.types.kind(id);
    if (!kind.same(kindArray) && !kind.same(kindList)) {
        return null;
    }
    const scalar = unmanaged(program, layout, program.types.argument(id, 0));
    const block = layout.select(program, id);
    if (scalar === null || block === null || !block.plainCollection()) {
        return null;
    }
    if (!block.inlineStorage.isEmpty()) {
        return inlineArray(block, scalar);
    }
    let result = new Transport(block, scalar, 0, scalar.keyword + "[]");
    result.conversion = "Adopt";
    if (kind.same(kindArray)) {
        const count = program.types.size(program.types.extent(id));
        if (count === null) {
            return null;
        }
        result.extent = count;
    }
    return result;
}
