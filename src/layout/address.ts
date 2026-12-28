import { Refusal, siteOf } from "@program/targets/refusal";
import { Id } from "@base/identity/id";
import type { ExternalKey } from "@core/storage/key";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { kindArray, kindAtomic } from "@types/domains/domains";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import { rowAt, rowCount } from "@platform/list";
import { fieldAt, ownStruct } from "./class.js";

// The array supplying a view must stay managed. Its elements, in contrast,
// must contain exactly the bytes described by Plain, including fixed fields.
export class Addressed {
    readonly origin: string;
    readonly elements: Set<uint32>;
    readonly inline: Set<uint32>;

    constructor(program: Program, selected: Selection) {
        let ranges = false;
        let elements = new Set<uint32>();
        let pending: TypeId[] = [];
        for (let i: uint32 = 0; i < rowCount(selected.demand); i += 1) {
            const item = rowAt(selected.demand, i);
            const key = item.subject;
            if (item.reason === "Type" && is<Id<TypeRow>>(key) && program.packed(key) !== null) {
                pending.add(key);
                continue;
            }
            if (item.reason !== "External" || !is<Id<ExternalKey>>(key)) continue;
            const row = program.external(key);
            const role = row.rules.effects.runtime ?? "";
            if (role === "pointer.address") {
                const element = program.types.argument(row.signature.result, 0);
                if (elements.add(element.position)) pending.add(element);
            } else if (role === "pointer.view" || role === "pointer.edit") {
                ranges = true;
                pending.add(program.types.argument(row.signature.result, 0));
            }
        }
        let inline = new Set<uint32>();
        for (let i: uint32 = 0; i < pending.count; i += 1) {
            const type = pending[i];
            if (!inline.add(type.position)) continue;
            if (program.types.kind(type).same(kindArray)) pending.add(program.types.argument(type, 0));
            if (!ownStruct(program, type)) continue;
            const fields = program.fieldsOf(type);
            if (fields === null) continue;
            for (let j: uint32 = 0; j < fields.count; j += 1) pending.add(fieldAt(program, type, j).type);
        }
        this.origin = elements.count === 0 ? "" : ranges ? "Memory" : "Pin";
        this.elements = move(elements);
        this.inline = move(inline);
    }

    // LLD 5a. Every raw address has the same representation within the program.
    conflict(program: Program, selected: Selection): Refusal | null {
        if (this.origin.isEmpty) return null;
        for (let i: uint32 = 0; i < rowCount(selected.demand); i += 1) {
            const item = rowAt(selected.demand, i);
            const key = item.subject;
            if (item.reason !== "Type" || !is<Id<TypeRow>>(key) || !program.types.kind(key).same(kindAtomic)) continue;
            const payload = program.classLayout(program.types.argument(key, 0));
            if (payload !== null && (payload.form.runtime ?? "") === "pointer.Pointer") {
                return new Refusal("CSHARP_LINK", "Atomic<Pointer<T>> requires one native word. A managed address in this program needs both its origin and its offset.", siteOf(program, item.origin));
            }
        }
        return null;
    }
}
