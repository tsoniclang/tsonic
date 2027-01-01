import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { PackedPlacement } from "@core/storage/packed";
import { type borrow, type mut, type uint32 } from "@platform/core";
import { attrAlign } from "@program/rows/attributes";
import { kindArray } from "@types/domains/domains";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import type { TypeId } from "@types/rows/type-rows";
import { fieldName } from "../../layout/class.js";
import { storageWrapper } from "../../layout/packed.js";
import { concat } from "../../platform/format.js";
import { Builtin, type Expression, Initializer } from "../../tree/expression.js";
import { Packing, StoredField, type Struct } from "../../tree/item.js";
import type { Tree } from "../../tree/tree.js";
import type { Forms } from "./typing.js";

export function initializer(
    tree: mut<Tree>,
    forms: Forms,
    type: TypeId,
    field: uint32,
    value: Id<Expression>,
): Initializer {
    const name = fieldName(forms.program, forms.layout.fields, type, field);
    const plan: borrow<PackedPlacement | null> = forms.program.packed(type);
    const wrapper = plan === null ? null : storageWrapper(plan, field);
    if (wrapper === null) {
        const fields = forms.program.fieldsOf(type);
        const changing = fields !== null && forms.program.field(forms.program.at(fields, field)).content.mutable();
        return new Initializer(name, changing ? tree.reborrow(value) : value);
    }
    let values = new IdList<Expression>();
    values.append(value);
    const args = tree.expressions.run(values);
    const stored = tree.expressions.add(new Builtin(forms.layout.structs.sibling(type, wrapper), args, false));
    return new Initializer(name, stored);
}

// Rust forbids an explicitly aligned type anywhere under repr(packed).
// Only inline children of a checked Plain class can reach this walk.
function explicitAlignment(program: Program, type: TypeId): boolean {
    if (program.types.kind(type).same(kindArray)) {
        return explicitAlignment(program, program.types.argument(type, 0));
    }
    const layout = program.classLayout(type);
    if (layout !== null && program.attributes.find(layout.origin, attrAlign) !== null) {
        const inner: borrow<PackedPlacement | null> = program.packed(type);
        if (inner === null) {
            return true;
        }
        let maximum: uint32 = 1;
        for (let i: uint32 = 0; i < inner.count(); i += 1) {
            const alignment = inner.at(i).alignment;
            if (maximum < alignment) {
                maximum = alignment;
            }
        }
        if (inner.alignment() > maximum) {
            return true;
        }
    }
    const fields = program.fieldsOf(type);
    if (fields === null) {
        return false;
    }
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        if (explicitAlignment(program, program.field(program.at(fields, i)).type)) {
            return true;
        }
    }
    return false;
}

export function packing(tree: mut<Tree>, program: Program, type: TypeId, row: mut<Struct>): Refusal | null {
    const plan: borrow<PackedPlacement | null> = program.packed(type);
    if (plan === null) {
        return null;
    }
    const layout = program.classLayout(type);
    const site = layout === null ? null : siteOf(program, layout.origin);
    const stride = plan.stride();
    if (
        plan.count() !== row.fields.count ||
        stride === null ||
        stride.word0 !== 0 ||
        stride.word1 !== 0 ||
        stride.word2 > 0x7fff_ffff ||
        plan.alignment() > 0x2000_0000
    ) {
        return new Refusal(
            "RUST_ATTRIBUTE",
            "The packed class has no complete layout within Rust storage limits.",
            site,
        );
    }
    const first = tree.storage.count();
    let maximum: uint32 = 1;
    let reduced = false;
    for (let i: uint32 = 0; i < plan.count(); i += 1) {
        const field = plan.at(i);
        const wrapper = storageWrapper(plan, field.logical);
        tree.storage.add(new StoredField(field.logical, wrapper));
        if (field.alignment > maximum) {
            maximum = field.alignment;
        }
        if (field.alignment < field.natural) {
            reduced = true;
        }
    }
    const outer: uint32 = plan.alignment() > maximum ? plan.alignment() : 0;
    const direct = reduced && outer === 0;
    const fields = program.fieldsOf(type);
    if (fields !== null && reduced) {
        for (let i: uint32 = 0; i < plan.count(); i += 1) {
            const stored = tree.storage.row(first + i);
            if (!direct && stored.wrapper === null) {
                continue;
            }
            const field = program.field(program.at(fields, stored.logical));
            if (!explicitAlignment(program, field.type)) {
                continue;
            }
            const origin = field.origin;
            return new Refusal(
                "RUST_ATTRIBUTE",
                concat("Rust cannot put explicitly aligned storage under packed field ", field.name),
                origin === null ? site : siteOf(program, origin),
            );
        }
    }
    row.packing = new Packing(first, plan.cap, outer, direct);
    return null;
}
