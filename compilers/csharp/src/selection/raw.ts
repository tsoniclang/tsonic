import { rolePointer } from "@source/facts";
import { kindSlice, kindUInt32, kindVoid } from "@types/domains/domains";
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
    if (link.resultForm === "Pointer" || link.resultForm === "LayoutQuery" || link.resultForm === "GenericPointer") {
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

function pointer(program: Program, type: TypeId, element: TypeId): boolean {
    const row = program.classLayout(type);
    return row !== null && rolePointer.same(row.form.runtime) && program.types.argument(type, 0).same(element);
}

// The metadata row selects the operation shape. Its name is used only to
// call the original method. All pointer and span positions share M0.
function genericPointer(program: Program, row: External, element: TypeId, signature: string): string {
    const sig = row.signature;
    if (sig.inputs.count === 0 || sig.receiver) {
        return "";
    }
    const count = program.input(program.at(sig.inputs, sig.inputs.count - 1));
    if (!program.types.kind(count.type).same(kindUInt32) || count.content.mutable()) {
        return "";
    }
    if (sig.inputs.count === 1 && signature === "16/1(System.UInt32):*<M0>") {
        return sig.content.owned() && pointer(program, sig.result, element) ? "Allocate" : "";
    }
    if (sig.inputs.count !== 2) {
        return "";
    }
    const first = program.input(program.at(sig.inputs, 0));
    if (!pointer(program, first.type, element)) {
        return "";
    }
    if (signature === "16/1(*<M0>,System.UInt32):System.Void") {
        return !first.content.mutable() && sig.content.owned() && program.types.kind(sig.result).same(kindVoid)
            ? "Free"
            : "";
    }
    if (!program.types.kind(sig.result).same(kindSlice) || !program.types.argument(sig.result, 0).same(element)) {
        return "";
    }
    const origins = program.types.binding(sig.origins);
    if (origins.count() !== 1) {
        return "";
    }
    const from = origins.at(0).parameter;
    if (from === null || from !== 0) {
        return "";
    }
    if (signature === "16/1(*<M0>,System.UInt32):System.ReadOnlySpan\u00601<M0>") {
        return sig.content.read() && first.content.read() ? "View" : "";
    }
    if (signature === "16/1(*<M0>,System.UInt32):System.Span\u00601<M0>") {
        return sig.content.mutable() && first.content.mutable() ? "Edit" : "";
    }
    return "";
}

function pointerAdapter(
    program: Program,
    layout: mut<Layout>,
    row: External,
    id: uint32,
    link: Supplier,
): Adapter | null {
    const owner = qualified(link.owner);
    const signature = link.signature;
    const actuals = row.application.actuals;
    if (owner === null || signature === null || actuals.count !== 1 || !link.raw) {
        return null;
    }
    const element = program.at(actuals, 0);
    const operation = genericPointer(program, row, element, signature);
    const sig = row.signature;
    const physical = layout.select(program, element);
    const output = layout.select(program, sig.result);
    if (operation.isEmpty() || physical === null || output === null) {
        return null;
    }
    let result = new Transport(output, physical, 0, physical.keyword);
    if (operation === "Allocate") {
        result.conversion = "Pointer";
    }
    const name = "global::" + owner + "." + link.name;
    const effects = row.rules.effects;
    let adapter = new Adapter(id, name, result, effects.mayFail, effects.executionMayFail);
    adapter.access = "raw";
    adapter.operation = operation;
    adapter.values.push(element.position);
    adapter.pointerOrigin = layout.shapes.table.addressed.origin;
    for (let i: uint32 = 0; i < sig.inputs.count; i += 1) {
        const input = program.input(program.at(sig.inputs, i));
        const value = layout.select(program, input.type);
        if (value === null) {
            return null;
        }
        let slot = new Transport(value, value, 0, value.keyword);
        if (i === 0 && sig.inputs.count === 2) {
            slot.conversion = "Pointer";
        }
        slot.mode = input.content.mutable() ? "ref " : input.content.read() ? "in " : "";
        adapter.inputs.push(slot);
    }
    return move(adapter);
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
        link.outputs.len() !== 0
    ) {
        return null;
    }
    if (link.resultForm === "GenericPointer") {
        return pointerAdapter(program, layout, row, id, link);
    }
    if (!sig.content.owned() || sig.inputs.count !== link.forms.len()) {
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
