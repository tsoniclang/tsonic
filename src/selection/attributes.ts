import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import type { uint32 } from "@platform/core";
import { type Attribute, attrAlign, attrClass, attrCname } from "@program/rows/attributes";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import { kindBFloat16, kindBoolean, kindFloat16, kindVoid } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import { tagged } from "../layout/union.js";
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
    if (names.frames.has(body) || layout.looped(body) || layout.raising.body(body) || names.variants.at(body, 0) !== null) return false;
    const signature = program.rows.instances.at(id).signature;
    if (signature.receiver || !signature.content.owned()) return false;
    if (!program.types.kind(signature.result).same(kindVoid) && !scalar(program, signature.result)) return false;
    for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
        const input = program.rows.inputs.at(program.rows.pool.at(signature.inputs, i));
        if (input.content.mutable() || !scalar(program, input.type)) return false;
    }
    return true;
}

// The shared compiler checked the spelling and uniqueness of source requests.
function symbols(program: Program, layout: Layout, names: OutputNames): Refusal | null {
    let emitted = new PairIndex();
    for (let i: uint32 = 0; i < program.rows.instances.count(); i += 1) {
        const id = new Id<InstanceKey>(i);
        if (!names.reached(id)) continue;
        const row = program.attributes.find(program.rows.instances.at(id).origin, attrCname);
        if (row === null) continue;
        if (emitted.insert(row.subject.node.position, 0, i) !== null || !callable(program, layout, names, id)) {
            return refuse(program, row, "Use a single non-failing host function with a scalar C signature.");
        }
    }
    for (let i: uint32 = 0; i < program.attributes.count(); i += 1) {
        const row = program.attributes.at(i);
        const marker = row.core;
        if (marker === null || !marker.same(attrCname)) continue;
        if (program.attributes.text(row) === "main") return refuse(program, row, "The symbol main belongs to the launcher.");
        if (emitted.lookup(row.subject.node.position, 0) === null) return refuse(program, row, "This function has no emitted host entry.");
    }
    return null;
}

// Propagate the requesting class through in-place fields and elements only. A tagged arm lives in UInt64 words.
function placements(program: Program, layout: Layout, names: OutputNames): Refusal | null {
    let origins = zeros(program.types.count());
    let pending = new Uint32Vector(0xffff_ffff);
    for (let i: uint32 = 0; i < names.structs.count(); i += 1) {
        const type = names.structs.row(i).type;
        const row = program.rows.classLayout(type);
        if (row === null || row.form.reference) continue;
        const request = program.attributes.find(row.origin, attrAlign);
        if (request === null || program.attributes.alignment(request) <= 8) continue;
        origins.replace(type.position, i + 1);
        pending.append(type.position);
    }
    while (pending.count() !== 0) {
        const from = pending.pop();
        const source = origins.at(from);
        for (let edge = layout.places.first(from); edge !== 0; edge = layout.places.next(edge)) {
            const target = layout.places.target(edge);
            const type = new Id<TypeRow>(target);
            if (!names.structs.uses(type) || program.rows.shared(type)) continue;
            if (tagged(program, type)) {
                if (layout.boxes.has(new Id<TypeRow>(from))) continue;
                const row = program.rows.classLayout(names.structs.row(source - 1).type);
                if (row === null) continue;
                const request = program.attributes.find(row.origin, attrAlign);
                if (request !== null) return refuse(program, request, "An inline tagged union arm has only eight-byte alignment.");
            }
            if (origins.at(target) !== 0) continue;
            origins.replace(target, source);
            pending.append(target);
        }
    }
    return null;
}

export function checkAttributes(program: Program, layout: Layout, names: OutputNames): Refusal | null {
    let exports = false;
    let wide = false;
    for (let i: uint32 = 0; i < program.attributes.count(); i += 1) {
        const row = program.attributes.at(i);
        const marker = row.core;
        if (marker === null) return refuse(program, row, "This library marker has no Mojo implementation.");
        if (marker.same(attrCname)) exports = true;
        if (marker.same(attrAlign)) {
            if (!row.place.same(attrClass)) return refuse(program, row, "A structural record alias has no distinct layout.");
            if (program.attributes.alignment(row) > 8) wide = true;
        }
    }
    if (exports) {
        const problem = symbols(program, layout, names);
        if (problem !== null) return problem;
    }
    return wide ? placements(program, layout, names) : null;
}
