import { Id } from "@base/identity/id";
import { type TypeRow } from "@types/rows/type-rows";
import type { PackedPlacement } from "@core/storage/packed";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import type { Layout } from "../layout/layout.js";
import { distinct, Placement, type Struct } from "../tree/item.js";

// Shared has already computed field positions and proved each loan.
// This step establishes whether an explicit CLR value can carry those bytes.
function project(plan: PackedPlacement, item: mut<Struct>): string | null {
    const size = plan.size();
    const alignment = plan.alignment();
    if (size === null || !size.fits(32) || size.word3 === 0 || size.word3 > 1048575) {
        return "the byte size is outside the CLR value type range";
    }
    if (alignment > 8) {
        return `the CLR cannot guarantee ${alignment}-byte managed base alignment`;
    }
    if (item.type.separate || item.type.indirect || item.properties.len() !== 0 || item.fields.len() !== plan.count()) {
        return "the CLR representation needs additional storage";
    }
    let result = new Placement(size.word3, alignment);
    let names = new Set<string>();
    names.insert(item.type.keyword);
    let aligned = alignment === 1;
    for (let order: uint32 = 0; order < plan.count(); order += 1) {
        const field = plan.at(order);
        const id = field.logical;
        if (
            id >= item.fields.len() ||
            !field.offset.fits(32) ||
            !field.size.fits(32) ||
            field.offset.word3 >= size.word3 ||
            field.size.word3 > size.word3 - field.offset.word3
        ) {
            return `field ${id} does not fit the CLR value`;
        }
        const type = item.fields[id];
        if (
            type.address ||
            type.indirect ||
            type.separate ||
            type.view ||
            (type.block && type.inlineStorage.isEmpty())
        ) {
            return `${item.names[id]} has no inline Plain representation`;
        }
        if (field.alignment === alignment) {
            aligned = true;
        }
        names.insert(item.names[id]);
        result.order.push(id);
        result.offsets.push(field.offset.word3);
    }
    if (!aligned) {
        result.anchor = distinct("alignment", names);
    }
    item.placement = move(result);
    return null;
}

export function packedTypes(program: Program, layout: Layout, types: mut<Struct[]>): Refusal | null {
    for (let i: uint32 = 0; i < layout.structs.len(); i += 1) {
        const type = new Id<TypeRow>(types[i].id);
        const plan: borrow<PackedPlacement | null> = program.packed(type);
        if (plan === null) {
            continue;
        }
        const why = project(plan, types[i]);
        if (why === null) {
            continue;
        }
        const value = program.classLayout(type);
        const site = value === null ? null : siteOf(program, value.origin);
        return new Refusal("CSHARP_ATTRIBUTE", `Cannot place packed ${types[i].type.keyword}. ${why}.`, site);
    }
    return null;
}
