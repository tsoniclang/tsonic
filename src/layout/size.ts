import type { Field, ClassLayout } from "@core/storage/layout";
import { attrAlign } from "@program/rows/attributes";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { kindUnion } from "@types/domains/domains";
import { fieldAt, ownStruct } from "./class.js";

// Conservative placement budget. Count each occurrence, including both
// paths through a diamond. Stop before expanding an oversized product.
// Unions contribute their tag and arms. A borrowed field ends its path.
const inlinePlaces: uint32 = 256;

export function separate(program: Program, root: TypeId): boolean {
    if (program.rows.shared(root)) return false;
    const source: borrow<ClassLayout | null> = program.rows.classLayout(root);
    const marker = source === null ? null : program.attributes.find(source.origin, attrAlign);
    return (marker !== null && program.attributes.alignment(marker) > 8) || largePayload(program, root);
}

export function largePayload(program: Program, root: TypeId): boolean {
    if (!ownStruct(program, root)) return false;
    let pending: TypeId[] = [root];
    let left = inlinePlaces;
    for (let i: uint32 = 0; i < pending.count; i += 1) {
        const type = pending[i];
        if (i !== 0 && program.rows.shared(type)) continue;
        if (program.types.kind(type).same(kindUnion)) {
            const count = program.types.memberCount(type);
            if (count > left) return true;
            left -= count;
            for (let n: uint32 = 0; n < count; n += 1) pending.add(program.types.member(type, n));
        } else {
            const fields = program.rows.fieldsOf(type);
            if (fields === null) continue;
            if (fields.count > left) return true;
            left -= fields.count;
            for (let n: uint32 = 0; n < fields.count; n += 1) {
                const field: borrow<Field> = fieldAt(program, type, n);
                if (field.content.owned()) pending.add(field.type);
            }
        }
    }
    return false;
}
