import { neverFails } from "@core/bodies/verified";
import { TypeNames } from "@program/targets/type-names";
import { exposeTypes, Spellings } from "./exposure.js";
import type { Instance } from "@core/bodies/function";
import { kindTask } from "@types/domains/domains";
import type { Entry } from "@program/rows/boundary";
import { StaticValue, type Export } from "../tree/item.js";
import { printType } from "../printer/types.js";
import { Writer } from "../printer/writer.js";
import type { FieldName } from "../layout/class.js";
import { checkArguments } from "../selection/arguments.js";
import { type borrow, is, move, type mut, type owned, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Reach } from "@program/targets/reach";
import { patterns } from "../emit/values/pattern.js";
import { foreign } from "../emit/adapters/foreign.js";
import { Refusal } from "@program/targets/refusal";
import { emitTypes } from "../emit/types/struct.js";
import type { Mark } from "../tree/attribute.js";
import { resolved } from "../layout/attributes.js";
import { EntryContext, Layout } from "../layout/layout.js";
import { emitModule } from "../emit/module.js";
import { concat } from "../platform/format.js";
import { printModule } from "../printer/module.js";
import { OutputStructs } from "../selection/structs.js";
import { type Link, resolveLinks } from "../selection/links.js";
import { selectExports } from "../selection/exports.js";
import { filePath, moduleName, modules } from "../selection/modules.js";
import type { RustOptions } from "../selection/options.js";
import { entryPoint } from "../emit/adapters/entry.js";
import { Forms } from "../emit/types/typing.js";
import { Module, Notice } from "../tree/item.js";
import { Tree } from "../tree/tree.js";
import { RustFile } from "./files.js";
import { RustExport, RustManifest } from "./manifest.js";
import { startModule } from "./start.js";

export class RustProject {
    readonly files: List<RustFile>;
    readonly manifest: RustManifest;

    constructor(files: owned<List<RustFile>>, manifest: owned<RustManifest>) {
        this.files = move(files);
        this.manifest = move(manifest);
    }
}

// One of the two is null.
export class RustEmission {
    readonly project: RustProject | null;
    readonly diagnostic: Refusal | null;

    constructor(project: owned<RustProject | null>, diagnostic: Refusal | null) {
        this.project = move(project);
        this.diagnostic = diagnostic;
    }
}

function refused(diagnostic: Refusal): RustEmission { return new RustEmission(null, diagnostic); }

export function emitProject(program: Program, options: RustOptions): RustEmission {
    const entries = selectExports(program, options);
    if (is<Refusal>(entries)) return refused(entries);
    const reach = new Reach(program, entries);
    const links = resolveLinks(program, reach, options.links);
    if (is<Refusal>(links)) return refused(links);
    let structs = new OutputStructs(program, reach, entries);
    const problem = structs.resolve(program, options.classes, options.fields);
    if (problem !== null) return refused(problem);
    let layout = plan(program, options, structs, reach, links);
    if (is<Refusal>(layout)) return refused(layout);
    const types = emitTypes(program, reach, layout, structs);
    if (is<Refusal>(types)) return refused(types);
    recordLazy(layout, types);
    const selected = modules(program, reach);
    let files = createList<RustFile>();
    let paths = createList<string>();
    let manifest = new RustManifest(program.main !== null, move(paths), createList<RustExport>());
    let root = new Tree();
    notices(root, program, layout);
    for (let i: uint32 = 0; i < reach.externals.count(); i += 1) {
        const reason = foreign(root, new Forms(program, layout), reach.externals.at(i), options.links, rowAt(links, i));
        if (reason !== null) return refused(reason);
    }
    for (let i: uint32 = 0; i < rowCount(selected); i += 1) {
        const file = rowAt(selected, i);
        const tree = emitModule(program, file, layout);
        if (is<Refusal>(tree)) return refused(tree);
        patterns(root, tree, program);
        const path = filePath(file.id);
        root.items.add(new Module(moduleName(file.id), path));
        appendRow(manifest.files, path);
        appendRow(files, new RustFile(path, printModule(tree, false), concat(moduleName(file.id), "::"), tree, root));
    }
    if (structs.exposed !== 0 || structs.sequences.count() !== 0) manifest.types = exposeTypes(root, program, structs, layout, new TypeNames(program, entries));
    patterns(root, types, program);
    if (types.items.count() !== 0) {
        root.items.add(new Module("tsonic_types", "tsonic_types.rs"));
        appendRow(manifest.files, "tsonic_types.rs");
        appendRow(files, new RustFile("tsonic_types.rs", printModule(types, false), "tsonic_types::", types, root));
    }
    const main = program.main;
    if (main !== null) root.items.add(startModule(program, main, layout.needsLoop(main.position)));
    else {
        let functions = new Spellings();
        for (let i: uint32 = 0; i < rowCount(entries); i += 1) functions.add(rowAt(entries, i).name);
        for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
            const entry = rowAt(entries, i);
            const alias = functions.get(entry.name, program.module(entry.root).name);
            const item = entryPoint(root, new Forms(program, layout), entry, alias);
            if (is<Refusal>(item)) return refused(item);
            root.items.add(item);
            appendRow(manifest.exports, describe(root, program, entry, item));
        }
    }
    const start = main === null ? "lib.rs" : "main.rs";
    appendRow(manifest.files, start);
    appendRow(files, new RustFile(start, printModule(root, true), "", root, root));
    return new RustEmission(new RustProject(move(files), move(manifest)), null);
}

function notices(root: mut<Tree>, program: Program, layout: Layout): void {
    for (let i: uint32 = 0; i < program.attributes.count(); i += 1) {
        const mark = rowAt(layout.attributes, i);
        if (mark.name === "notice") root.items.add(new Notice(program.attributes.at(i).label, mark.text));
    }
}

function recordLazy(layout: mut<Layout>, types: Tree): void {
    for (let i: uint32 = 0; i < types.items.count(); i += 1) {
        const item = types.items.row(i);
        if (is<StaticValue>(item) && item.lazy) layout.lazyConstants.replace(item.index, 1);
    }
}

function plan(program: Program, options: RustOptions, structs: OutputStructs, reach: Reach, links: List<Link>): Layout | Refusal {
    let attributes = createList<Mark>();
    for (let i: uint32 = 0; i < program.attributes.count(); i += 1) {
        const mark = resolved(program, options.markers, i);
        if (is<Refusal>(mark)) return mark;
        appendRow(attributes, mark);
    }
    let fields = createList<FieldName>();
    for (let i: uint32 = 0; i < rowCount(options.fields); i += 1) {
        const field = rowAt(options.fields, i);
        appendRow(fields, field);
    }
    for (let i: uint32 = 0; i < rowCount(options.loops); i += 1) {
        if (rowAt(options.loops, i) >= program.externals()) {
            return new Refusal("RUST_LINK", "Unknown external site for loop registration", null);
        }
    }
    const context = new EntryContext(program, options.test, options.loops);
    let layout = new Layout(program, move(attributes), context, structs.deliveries, move(fields));
    for (let i: uint32 = 0; i < reach.externals.count(); i += 1) {
        if (rowAt(links, i).unsafe()) layout.unsafeCalls.replace(reach.externals.at(i).position, 1);
    }
    const bound = checkArguments(program, layout, reach, structs, options.bounds);
    if (bound !== null) return bound;
    return move(layout);
}

function describe(tree: Tree, program: Program, entry: Entry, item: Export): RustExport {
    const instance: borrow<Instance> = program.instance(entry.instance);
    const boundary = item.boundary;
    const fails = boundary === null ? !instance.code.effect().same(neverFails) : boundary.fails || boundary.gate.site !== null;
    const waits = boundary !== null && boundary.gate.waits;
    let row = new RustExport(entry.name, program.module(entry.root).name, item.alias, fails, waits);
    row.task = !waits && program.types.kind(instance.signature.result).same(kindTask);
    for (let i: uint32 = 0; i < item.inputs.count; i += 1) {
        let writer = new Writer();
        writer.surface = true;
        printType(writer, tree, tree.types.at(tree.types.item(item.inputs, i)));
        appendRow(row.types, writer.finish());
    }
    return move(row);
}
