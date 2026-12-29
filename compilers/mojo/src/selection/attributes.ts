import { needsUnits } from "../layout/class.js";
import { raises } from "../layout/raising.js";
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { rowAt, rowCount, type List } from "@platform/list";
import type { uint32 } from "@platform/core";
import { type Attribute, attrAlign, attrClass, attrCname, attrPacked } from "@program/rows/attributes";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import { kindBFloat16, kindBoolean, kindFloat16, kindVoid } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import { concat } from "../platform/format.js";
import type { OutputNames } from "./names.js";

function refuse(program: Program, row: Attribute, reason: string): Refusal {
    const action = concat(concat("Mojo cannot apply ", row.marker), concat(" to ", row.label));
    const message = concat(action, concat(". ", reason));
    return new Refusal("MOJO_ATTRIBUTE", message, siteOf(program, row.site));
}

// A C entry has the written scalar parameters and result. No hidden slot or error crosses this boundary.
function scalar(program: Program, type: TypeId): boolean {
    const kind = program.types.kind(type);
    return kind.same(kindBoolean) || (kind.numeric() && !kind.same(kindFloat16) && !kind.same(kindBFloat16));
}

function callable(program: Program, layout: Layout, names: OutputNames, id: InstanceId): boolean {
    const body = layout.bodies.instance(id);
    if (
        names.frames.has(body) ||
        layout.looped(body) ||
        raises(program.instance(id).code) ||
        names.variants.at(body, 0) !== null
    ) {
        return false;
    }
    const signature = program.instance(id).signature;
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

// Mojo array lengths and byte displacements use a signed native Int.
function placements(program: Program, names: OutputNames): Refusal | null {
    for (let i: uint32 = 0; i < names.structs.count(); i += 1) {
        const type = names.structs.row(i).type;
        const plan = program.packed(type);
        if (plan === null) {
            continue;
        }
        const layout = program.classLayout(type);
        if (layout === null) {
            continue;
        }
        const site = siteOf(program, layout.origin);
        const size = plan.size();
        if (size === null || size.word2 > 0x7fff_ffff) {
            return new Refusal("MOJO_ATTRIBUTE", "The packed stride exceeds the range of a Mojo Int", site);
        }
        if (layout.form.encoded || layout.form.external !== null) {
            return new Refusal("MOJO_ATTRIBUTE", "A packed class needs its own storage on both host and device", site);
        }
        for (let position: uint32 = 0; position < plan.count(); position += 1) {
            const field = plan.at(position);
            if (field.alignment > 16 && needsUnits(field, plan.alignment())) {
                return new Refusal("MOJO_ATTRIBUTE", "A packed field needs a storage unit wider than UInt128", site);
            }
        }
    }
    return null;
}

// The shared compiler checked the spelling and uniqueness of source requests.
function symbols(program: Program, layout: Layout, names: OutputNames, selected: List<uint32>): Refusal | null {
    let emitted = new PairIndex();
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        const id = new Id<InstanceKey>(i);
        if (!names.reached(id)) {
            continue;
        }
        const row = program.attributes.find(program.instance(id).origin, attrCname);
        if (row === null) {
            continue;
        }
        if (emitted.insert(row.subject.node.position, 0, i) !== null || !callable(program, layout, names, id)) {
            return refuse(program, row, "Use a single non-failing host function with a scalar C signature.");
        }
    }
    for (let i: uint32 = 0; i < rowCount(selected); i += 1) {
        const row = program.attributes.at(rowAt(selected, i));
        const marker = row.core;
        if (marker === null || !marker.same(attrCname)) {
            continue;
        }
        if (program.attributes.text(row) === "main") {
            return refuse(program, row, "The symbol main belongs to the launcher.");
        }
        if (emitted.lookup(row.subject.node.position, 0) === null) {
            return refuse(program, row, "This function has no emitted host entry.");
        }
    }
    return null;
}

export function checkAttributes(
    program: Program,
    layout: Layout,
    names: OutputNames,
    selected: List<uint32>,
): Refusal | null {
    let exports = false;
    let packed = false;
    for (let i: uint32 = 0; i < rowCount(selected); i += 1) {
        const row = program.attributes.at(rowAt(selected, i));
        const marker = row.core;
        if (marker === null) {
            return refuse(program, row, "This library marker has no Mojo implementation.");
        }
        if (marker.same(attrPacked)) {
            packed = true;
        }
        if (marker.same(attrCname)) {
            exports = true;
        }
        if (marker.same(attrAlign)) {
            if (!row.place.same(attrClass)) {
                return refuse(program, row, "A structural record alias has no distinct layout.");
            }
        }
    }
    if (packed) {
        const problem = placements(program, names);
        if (problem !== null) {
            return problem;
        }
    }
    if (exports) {
        const problem = symbols(program, layout, names, selected);
        if (problem !== null) {
            return problem;
        }
    }
    return null;
}
