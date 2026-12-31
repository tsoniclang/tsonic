import { attrField } from "@program/rows/attributes";
import { IdList } from "@base/identity/list";
import type { Origin } from "@core/storage/origin";
import type { CallSignature } from "@core/storage/signature";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { kindBoolean, kindVoid, kindFloat16, kindBFloat16 } from "@types/domains/domains";
import { type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Layout } from "../layout/layout.js";
import { Mark } from "../tree/attribute.js";
import type { Tree } from "../tree/tree.js";
import type { Run } from "../tree/run.js";

function scalar(program: Program, type: TypeId): boolean {
    const kind = program.types.kind(type);
    return kind.same(kindBoolean) || (kind.numeric() && !kind.same(kindFloat16) && !kind.same(kindBFloat16));
}

// No unwinding or failure result may cross the C calling convention.
export function compatible(program: Program, signature: CallSignature): boolean {
    if (signature.receiver || !signature.content.owned()) {
        return false;
    }
    if (!program.types.kind(signature.result).same(kindVoid) && !scalar(program, signature.result)) {
        return false;
    }
    for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
        const input = program.input(program.at(signature.inputs, i));
        if (input.content.mutable() || !scalar(program, input.type)) {
            return false;
        }
    }
    return true;
}

export function marks(
    tree: mut<Tree>,
    program: Program,
    layout: Layout,
    origin: Origin,
    type: TypeId | null,
): Run<Mark> {
    let ids = new IdList<Mark>();
    for (let i: uint32 = 0; i < rowCount(layout.attributes); i += 1) {
        const row = program.attributes.at(rowAt(layout.selection.facts.attributes, i));
        const mark = rowAt(layout.attributes, i);
        if (mark.name === "notice" || mark.name === "packed") {
            continue;
        }
        if (mark.name === "align" && type !== null && program.packed(type) !== null) {
            continue;
        }
        if (row.subject.node.same(origin.node) && !row.place.same(attrField)) {
            if (
                type !== null &&
                program.implicit(type) &&
                mark.name === "derive" &&
                (mark.text === "core::clone::Clone" || mark.text === "std::clone::Clone")
            ) {
                continue;
            }
            if (
                type !== null &&
                layout.bitwise(type) &&
                mark.name === "derive" &&
                (mark.text === "core::marker::Copy" || mark.text === "std::marker::Copy")
            ) {
                continue;
            }
            ids.append(tree.attributes.add(mark));
        } else if (type !== null && row.place.same(attrField)) {
            const fields = program.fieldsOf(type);
            if (fields === null) {
                continue;
            }
            for (let j: uint32 = 0; j < fields.count; j += 1) {
                const field = program.field(program.at(fields, j));
                const site = field.origin;
                if (site !== null && row.subject.node.same(site.node)) {
                    ids.append(tree.attributes.add(new Mark(mark.name, mark.text, mark.bytes, j)));
                }
            }
        }
    }
    return tree.attributes.run(ids);
}
