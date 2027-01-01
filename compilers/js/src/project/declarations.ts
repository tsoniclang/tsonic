import { zeros } from "@base/identity/uint32-vector";
import { Host, type SelectedBody } from "@program/targets/control/bodies";
import { type borrow, move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { TextIndex } from "@base/text/text-index";
import { numberedName } from "@base/text/digits";
import type { Entry } from "@program/rows/boundary";
import type { Selection } from "@program/targets/publication/select";
import type { Program } from "@program/rows/program";
import type { Layout } from "../layout/layout.js";
import { concat } from "../platform/format.js";
import { bindingName } from "../printer/words.js";
import { Writer } from "../printer/writer.js";
import type { OutputModule, OutputModules } from "../selection/modules.js";
import { JavaScriptFile } from "./files.js";
import type { JavaScriptExport } from "./manifest.js";
import { claim, Declaration, Keys, property, PublicTypes } from "./types.js";

function parameterName(body: SelectedBody, i: uint32): string | null {
    const receiver = body.signature.receiver;
    if (receiver !== null && i === 0) {
        return body.binding(receiver).name;
    }
    const at: uint32 = receiver === null ? i : i - 1;
    return body.binding(rowAt(body.signature.parameters, at)).name;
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
        const local = types.local(alias.name);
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

function parameters(d: mut<Declaration>, types: PublicTypes, entry: Entry, row: JavaScriptExport): void {
    const instance = types.program.instance(entry.instance);
    const inputs = instance.signature.inputs;
    const selection: borrow<Selection> = types.layout.selection;
    const body = selection.body(selection.facts.bodies.instance(entry.instance), new Host());
    let names = new TextIndex(0xffff_ffff);
    let locations: uint32 = 0;
    for (let i: uint32 = 0; i < inputs.count; i += 1) {
        const name = parameterName(body, i);
        if (name !== null && bindingName(name)) {
            names.intern(name);
        }
        if (rowAt(row.parameters, i) === "Location") {
            locations += 1;
        }
    }
    const keys = new Keys(locations, d.locals);
    for (let i: uint32 = 0; i < locations; i += 1) {
        d.key(keys.type(i), i === 0);
    }
    if (locations !== 0) {
        d.out.text(">");
    }
    let slot: uint32 = 0;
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
            const word = claim(names, text ?? "argument");
            d.out.text(names.key(word));
        }
        d.out.text(": ");
        if (place) {
            const word = claim(names, locations === 1 ? "key" : numberedName("key", slot + 1));
            types.location(d, input.type, keys.type(slot), names.key(word));
            slot += 1;
        } else {
            types.write(d, input.type);
        }
    }
    if (row.result === "Location") {
        if (inputs.count !== 0) {
            d.out.text(", ");
        }
        const word = claim(names, "keys");
        d.out.text(names.key(word));
        d.out.text(": (string | number | null)[]): object");
    } else {
        d.out.text("): ");
        types.write(d, instance.signature.result);
    }
    d.out.text(";");
    d.out.line();
}

function signature(d: mut<Declaration>, types: PublicTypes, entry: Entry, row: JavaScriptExport): void {
    // A local type and a function can merge. Two re-exports of the same spelling cannot.
    const local = types.local(row.name);
    const shared = local !== row.name;
    const direct = !shared && bindingName(row.name);
    let name = local;
    if (!shared && !direct) {
        const word = claim(d.locals, row.name);
        name = d.locals.key(word);
    }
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
    for (let i: uint32 = 0; i < types.program.aliases(); i += 1) {
        const alias = types.program.alias(i);
        if (alias.root.same(module.module)) {
            d.locals.intern(types.local(alias.name));
        }
    }
    for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
        const entry = rowAt(entries, i);
        if (entry.root.same(module.module)) {
            d.locals.intern(entry.name);
        }
    }
    aliases(d, types, module);
    let hasDefault = false;
    for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
        const entry = rowAt(entries, i);
        if (!entry.root.same(module.module)) {
            continue;
        }
        signature(d, types, entry, rowAt(rows, i));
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
    let d = new Declaration(program.types.count());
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
