import { optionalPayload } from "@program/types/type-contents";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "./layout.js";

export class FieldLifetimes implements ImplicitlyCopyable {
    readonly address: uint32;
    readonly first: uint32;
    readonly count: uint32;

    constructor(address: uint32, first: uint32, count: uint32) {
        this.address = address;
        this.first = first;
        this.count = count;
    }
}

export function aggregate(program: Program, type: TypeId): TypeId {
    return optionalPayload(program, type) ?? type;
}

export function insideCount(program: Program, layout: Layout, type: TypeId): uint32 {
    if (!layout.lifetime(type)) {
        return 0;
    }
    const count = layout.lifetimeCount(aggregate(program, type));
    return count === 0 ? 1 : count;
}

export function fieldLifetimes(program: Program, layout: Layout, type: TypeId, position: uint32): FieldLifetimes {
    const fields = program.fieldsOf(type);
    let last: uint32 = 0;
    for (let i: uint32 = 0; fields !== null && i < fields.count; i += 1) {
        const field = program.field(program.at(fields, i));
        const loan = !field.content.owned() && layout.pointer(field.type, field.content);
        // An enum of references has one name for what it refers to.
        const view = !field.content.owned() && !loan && layout.viewAddress(field.type);
        const address: uint32 = loan || view ? last + 1 : 0;
        const inside = insideCount(program, layout, field.type);
        const count: uint32 = view && inside !== 0 ? 1 : inside;
        const start: uint32 = loan ? last + 2 : last + 1;
        const first: uint32 = view ? address : start;
        if (i === position) {
            return new FieldLifetimes(address, first, count);
        }
        last = view ? address : first + count - 1;
    }
    // Behind the last field: how many names there are.
    return new FieldLifetimes(0, last + 1, 0);
}

export function namesFields(program: Program, layout: Layout, type: TypeId): boolean {
    const row = program.classLayout(type);
    return (
        program.fieldsOf(type) !== null &&
        (row === null || row.form.external === null) &&
        program.packed(type) === null &&
        !layout.containsItself(type)
    );
}
