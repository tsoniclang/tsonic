import { zeros } from "@base/identity/uint32-vector";
import { Host, type SelectedBody } from "@program/targets/control/bodies";
import { type borrow, move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { scalarAt, sliceUnits, unitLength } from "@platform/strings";
import type { Entry } from "@program/rows/boundary";
import type { Selection } from "@program/targets/control/select";
import type { Program } from "@program/rows/program";
import type { Layout } from "../layout/layout.js";
import { concat, decimal } from "../platform/format.js";
import { bindingName } from "../printer/words.js";
import { Writer } from "../printer/writer.js";
import type { OutputModule, OutputModules } from "../selection/modules.js";
import { JavaScriptFile } from "./files.js";
import type { JavaScriptExport } from "./manifest.js";
import { Declaration, property, PublicTypes } from "./types.js";

// Generated argument, key and local binding names start with more dollar signs than any authored name.
function reserve(prefix: string, name: string): string {
    let i: uint32 = 0;
    while (i < unitLength(name)) {
        const scalar = scalarAt(name, i);
        if (scalar === null || scalar !== 36) {
            break;
        }
        i += 1;
    }
    if (i < unitLength(prefix)) {
        return prefix;
    }
    return concat(sliceUnits(name, 0, i) ?? "", "$");
}

function parameterName(body: SelectedBody, i: uint32): string | null {
    const receiver = body.signature.receiver;
    if (receiver !== null && i === 0) {
        return body.binding(receiver).name;
    }
    const at: uint32 = receiver === null ? i : i - 1;
    return body.binding(rowAt(body.signature.parameters, at)).name;
}

function prefixOf(program: Program, selection: Selection): string {
    const entries: borrow<List<Entry>> = selection.facts.entries;
    let prefix = "$";
    for (let i: uint32 = 0; i < program.aliases(); i += 1) {
        const alias = program.alias(i);
        if (selection.facts.names.selected(alias.root)) {
            prefix = reserve(prefix, alias.name);
        }
    }
    for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
        const entry = rowAt(entries, i);
        prefix = reserve(prefix, entry.name);
        const body = selection.body(selection.facts.bodies.instance(entry.instance), new Host());
        const count = program.instance(entry.instance).signature.inputs.count;
        for (let j: uint32 = 0; j < count; j += 1) {
            const named = parameterName(body, j);
            if (named !== null) {
                prefix = reserve(prefix, named);
            }
        }
    }
    return prefix;
}

function publish(out: mut<Writer>, local: string, name: string): void {
    out.text("export { ");
    out.text(local);
    out.text(" as ");
    property(out, name);
    out.text(" };");
    out.line();
}

function aliases(d: mut<Declaration>, types: PublicTypes, module: OutputModule): void {
    for (let i: uint32 = 0; i < types.program.aliases(); i += 1) {
        const alias = types.program.alias(i);
        if (!alias.root.same(module.module)) {
            continue;
        }
        const local = types.local(d.prefix, alias.name);
        d.out.text(local === alias.name ? "export type " : "type ");
        d.out.text(local);
        d.out.text(" = ");
        types.expand(d, alias.type);
        d.out.text(";");
        d.out.line();
        if (local !== alias.name) {
            publish(d.out, local, alias.name);
        }
    }
}

function keys(d: mut<Declaration>, row: JavaScriptExport): void {
    let first = true;
    for (let i: uint32 = 0; i < rowCount(row.parameters); i += 1) {
        if (rowAt(row.parameters, i) !== "Location") {
            continue;
        }
        d.key(i, first);
        first = false;
    }
    if (!first) {
        d.out.text(">");
    }
}

function parameters(d: mut<Declaration>, types: PublicTypes, entry: Entry, row: JavaScriptExport): void {
    const instance = types.program.instance(entry.instance);
    const inputs = instance.signature.inputs;
    const selection: borrow<Selection> = types.layout.selection;
    const body = selection.body(selection.facts.bodies.instance(entry.instance), new Host());
    keys(d, row);
    d.out.text("(");
    for (let i: uint32 = 0; i < inputs.count; i += 1) {
        if (i !== 0) {
            d.out.text(", ");
        }
        const input = types.program.input(types.program.at(inputs, i));
        const text = parameterName(body, i);
        const place = rowAt(row.parameters, i) === "Location";
        if (text !== null && bindingName(text)) {
            d.out.text(text);
        } else {
            d.out.text(concat(concat(d.prefix, "arg"), decimal(i)));
        }
        d.out.text(": ");
        if (place) {
            types.location(d, input.type, i);
        } else {
            types.write(d, input.type);
        }
    }
    if (row.result === "Location") {
        if (inputs.count !== 0) {
            d.out.text(", ");
        }
        d.out.text(concat(d.prefix, "keys: (string | number | null)[]): object"));
    } else {
        d.out.text("): ");
        types.write(d, instance.signature.result);
    }
    d.out.text(";");
    d.out.line();
}

function signature(d: mut<Declaration>, types: PublicTypes, entry: Entry, row: JavaScriptExport, i: uint32): void {
    // A local type and a function can merge. Two re-exports of the same spelling cannot.
    const local = types.local(d.prefix, row.name);
    const shared = local !== row.name;
    const direct = !shared && bindingName(row.name);
    const name = shared || direct ? local : concat(concat(d.prefix, "entry"), decimal(i));
    if (direct) {
        d.out.text("export ");
    }
    d.out.text("declare function ");
    d.out.text(name);
    parameters(d, types, entry, row);
    if (!direct && !shared) {
        publish(d.out, name, row.name);
    }
}

function root(
    d: mut<Declaration>,
    types: PublicTypes,
    module: OutputModule,
    entries: List<Entry>,
    rows: List<JavaScriptExport>,
): string {
    d.out = new Writer("");
    aliases(d, types, module);
    let hasDefault = false;
    for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
        const entry = rowAt(entries, i);
        if (!entry.root.same(module.module)) {
            continue;
        }
        signature(d, types, entry, rowAt(rows, i), i);
        if (entry.name === "default") {
            hasDefault = true;
        }
    }
    types.definitions(d);
    // NodeNext resolves .mjs to .d.mts and the .js reference below to .d.ts.
    const target = concat(concat(' from "', module.relative(concat(module.stem, ".js"))), '";\n');
    const forward = concat("export *", target);
    return hasDefault ? concat(forward, concat("export { default }", target)) : forward;
}

export function declarations(
    program: Program,
    layout: Layout,
    modules: OutputModules,
    selection: Selection,
    rows: List<JavaScriptExport>,
): List<JavaScriptFile> {
    const entries: borrow<List<Entry>> = selection.facts.entries;
    let files = createList<JavaScriptFile>();
    let d = new Declaration(program.types.count(), prefixOf(program, selection));
    let seen = zeros(modules.count());
    for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
        const home = rowAt(entries, i).root;
        const position = modules.position(home);
        if (seen.at(position) !== 0) {
            continue;
        }
        seen.replace(position, 1);
        const module = modules.at(position);
        const types = new PublicTypes(program, layout, home, selection, modules);
        const forward = root(d, types, module, entries, rows);
        appendRow(files, new JavaScriptFile(module.types, d.out.finish(), null, ""));
        appendRow(files, new JavaScriptFile(concat(module.stem, ".d.mts"), forward, null, ""));
    }
    if (d.hasBrands) {
        appendRow(files, new JavaScriptFile("handles.d.ts", d.brands.finish(), null, ""));
    }
    return move(files);
}
