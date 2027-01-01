import { rolePointerAddress, rolePointer } from "@source/facts";
import { Id } from "@base/identity/id";
import type { ExternalKey } from "@core/storage/key";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { kindArray, kindSlice } from "@types/domains/domains";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/publication/select";
import { rowAt, rowCount } from "@platform/list";
import { fieldAt, ownStruct } from "./class.js";

// The array supplying a view must stay managed. Its elements, in contrast,
// must contain exactly the bytes described by Plain, including fixed fields.
export class Addressed {
    readonly origin: string;
    readonly elements: Set<uint32>;
    readonly inline: Set<uint32>;

    constructor(program: Program, selected: Selection) {
        let elements = new Set<uint32>();
        let ranges = false;
        let pending: TypeId[] = [];
        for (let i: uint32 = 0; i < rowCount(selected.facts.demand); i += 1) {
            const item = rowAt(selected.facts.demand, i);
            const key = item.subject;
            if (item.reason === "Type" && is<Id<TypeRow>>(key) && program.packed(key) !== null) {
                pending.push(key);
                continue;
            }
            if (item.reason !== "External" || !is<Id<ExternalKey>>(key)) {
                continue;
            }
            const row = program.external(key);
            if (row.rules.effects.runtime === null && row.application.actuals.count === 1) {
                const signature = row.signature;
                for (let j: uint32 = 0; j <= signature.inputs.count; j += 1) {
                    const type =
                        j === signature.inputs.count
                            ? signature.result
                            : program.input(program.at(signature.inputs, j)).type;
                    const owner = program.classLayout(type);
                    if (owner !== null && rolePointer.same(owner.form.runtime)) {
                        pending.push(program.types.argument(type, 0));
                        if (program.types.kind(signature.result).same(kindSlice)) {
                            ranges = true;
                        }
                    }
                }
            }
            if (rolePointerAddress.same(row.rules.effects.runtime)) {
                const element = program.types.argument(row.signature.result, 0);
                if (elements.insert(element.position)) {
                    pending.push(element);
                }
            }
        }
        let inline = new Set<uint32>();
        for (let i: uint32 = 0; i < pending.len(); i += 1) {
            const type = pending[i];
            if (!inline.insert(type.position)) {
                continue;
            }
            if (program.types.kind(type).same(kindArray)) {
                pending.push(program.types.argument(type, 0));
            }
            if (!ownStruct(program, type)) {
                continue;
            }
            const fields = program.fieldsOf(type);
            if (fields === null) {
                continue;
            }
            for (let j: uint32 = 0; j < fields.count; j += 1) {
                pending.push(fieldAt(program, type, j).type);
            }
        }
        this.origin = elements.len() === 0 ? "" : ranges ? "Range" : "Pin";
        this.elements = move(elements);
        this.inline = move(inline);
    }
}
