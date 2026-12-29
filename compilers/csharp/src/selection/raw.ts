import { rolePointer } from "@source/facts";
// LLD 6 §21. Only the exact scalar or pointer declared by the native
// method can cross this boundary. The exposed address has no CLR pointer type.
import type { Program } from "@program/rows/program";
import type { External } from "@program/rows/boundary";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import { qualified } from "../layout/platform.js";
import { Adapter, Transport } from "../tree/binding.js";
import type { Supplier } from "./names.js";
import { metadata, transport } from "./arguments.js";
import { unmanaged } from "./generic.js";

export function rawCall(link: Supplier): boolean {
    if (link.resultForm === "Pointer" || link.resultForm === "LayoutQuery") {
        return true;
    }
    for (const form of link.forms) {
        if (form === "Pointer") {
            return true;
        }
    }
    return false;
}

function part(program: Program, layout: mut<Layout>, id: TypeId, form: string): Transport | null {
    if (form === "direct" || form === "LayoutQuery") {
        const value = transport(program, id);
        if (value === null || value.keyword === "global::Tsonic.Runtime.Text") {
            return null;
        }
        return new Transport(value, value, 0, metadata(value));
    }
    if (form !== "Pointer") {
        return null;
    }
    const head = program.classLayout(id);
    if (head === null || !rolePointer.same(head.form.runtime)) {
        return null;
    }
    const scalar = transport(program, program.types.argument(id, 0));
    const address = layout.select(program, id);
    if (scalar === null || address === null || scalar.keyword === "global::Tsonic.Runtime.Text") {
        return null;
    }
    let result = new Transport(address, scalar, 0, "*<" + metadata(scalar) + ">");
    result.conversion = "Pointer";
    return result;
}

export function rawAdapter(
    program: Program,
    layout: mut<Layout>,
    row: External,
    id: uint32,
    link: Supplier,
): Adapter | null {
    const owner = qualified(link.owner);
    const signature = link.signature;
    const sig = row.signature;
    if (
        owner === null ||
        signature === null ||
        link.instance ||
        link.access !== "method" ||
        link.omitted !== 0 ||
        link.fixed.len() !== 0 ||
        link.outputs.len() !== 0 ||
        sig.inputs.count !== link.forms.len()
    ) {
        return null;
    }
    const result = part(program, layout, sig.result, link.resultForm);
    if (result === null) {
        return null;
    }
    const name = "global::" + owner + "." + link.name;
    const effects = row.rules.effects;
    const actuals = row.application.actuals;
    if (link.resultForm === "LayoutQuery") {
        if (actuals.count !== 1 || sig.inputs.count !== 0 || signature !== "16/1():" + result.native) {
            return null;
        }
        const arg = unmanaged(program, layout, program.at(actuals, 0));
        if (arg === null) {
            return null;
        }
        return new Adapter(id, name + "<" + arg.keyword + ">", result, effects.mayFail, effects.executionMayFail);
    }
    if (actuals.count !== 0) {
        return null;
    }
    let adapter = new Adapter(id, name, result, effects.mayFail, effects.executionMayFail);
    adapter.access = "raw";
    adapter.pointerOrigin = layout.shapes.table.addressed.origin;
    let types: string[] = [];
    for (let i: uint32 = 0; i < sig.inputs.count; i += 1) {
        const input = program.input(program.at(sig.inputs, i));
        const slot = part(program, layout, input.type, link.forms[i]);
        if (slot === null || input.content.mutable()) {
            return null;
        }
        if (slot.conversion === "Pointer" && result.conversion === "Pointer" && !adapter.pointerOrigin.isEmpty()) {
            return null;
        }
        let value = slot;
        if (input.content.read()) {
            value.mode = "in ";
        }
        types.push(value.native);
        adapter.inputs.push(value);
    }
    if (signature !== "0/0(" + types.join(",") + "):" + result.native) {
        return null;
    }
    return move(adapter);
}
