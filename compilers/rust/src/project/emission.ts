import { zeros } from "@base/identity/uint32-vector";
import { EndPlan } from "../layout/ends.js";
import { classReads } from "../layout/union.js";
import { NativeRequirements } from "../layout/bounds.js";
import { Definitions } from "@program/targets/definitions";
import { Needs } from "@program/targets/needs/sites";
import { Requirements } from "@program/targets/needs/carry";
import { WrittenDefinitions } from "@program/targets/needs/supply";
import { Families, NativeForms } from "../layout/definitions.js";
import { References } from "./references.js";
import { TextIndex } from "@base/text/text-index";
import { Statements } from "../printer/statement.js";
import type { Assembly, Program } from "@program/rows/program";
import { driverCalls } from "../emit/adapters/driver.js";
import type { OutputStructs } from "../selection/structs.js";
import { Spellings, exposeTypes } from "./exposure.js";
import type { Instance } from "@core/bodies/function";
import { kindTask } from "@types/domains/domains";
import type { Entry } from "@program/rows/boundary";
import { type Export, Module, Notice } from "../tree/item.js";
import { printType } from "../printer/types.js";
import { NestedBlocks, Writer } from "../printer/writer.js";
import { type FieldName, localField } from "../layout/class.js";
import { callbacks } from "../selection/once.js";
import { checkArguments, uniformLinks } from "../selection/arguments.js";
import { type borrow, is, move, type mut, type owned, type uint32 } from "@platform/core";
import { type List, appendRow, createList, editRow, popRow, rowAt, rowCount, swapRows } from "@platform/list";
import { foreign } from "../emit/adapters/foreign.js";
import { Refusal } from "@program/targets/refusal";
import { callDemand } from "../emit/types/arrow.js";
import { emitArrows, emitTypes } from "../emit/types/struct.js";
import type { Mark } from "../tree/attribute.js";
import { resolved } from "../layout/attributes.js";
import { EntryContext, Layout } from "../layout/layout.js";
import { emitModule } from "../emit/module.js";
import { shareViews } from "../emit/values/union.js";
import { concat } from "../platform/format.js";
import {
    type Draft,
    definitions,
    printModule,
    printThreads,
    requiresBoundary,
    unicodeModule,
} from "../printer/modules/module.js";
import type { Selection } from "@program/targets/publication/select";
import { type Providers, resolveLinks } from "../selection/links.js";
import { type Selected, selectExports } from "../selection/exports.js";
import { type OutputModule, OutputModules, rootNames } from "../selection/modules.js";
import type { RustOptions } from "../selection/options.js";
import { entryPoint } from "../emit/adapters/entry.js";
import { Forms } from "../emit/types/typing.js";
import { Tree } from "../tree/tree.js";
import { RustFile } from "../printer/files.js";
import { RustExport, RustManifest } from "./manifest.js";
import { startModule } from "./start.js";
import { RustNames, qualified, validModulePrefix, valueWord } from "../selection/names.js";
import { itemNames } from "../selection/members.js";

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

function refused(diagnostic: Refusal): RustEmission {
    return new RustEmission(null, diagnostic);
}

export function emitProject(assembly: mut<Assembly>, options: RustOptions): RustEmission {
    let output = selectExports(assembly, options);
    if (is<Refusal>(output)) {
        return refused(output);
    }
    return emitSelected(assembly.program, options, output);
}

export function emitSelected(program: Program, options: RustOptions, output: mut<Selected>): RustEmission {
    const selection: borrow<Selection> = output.selection;
    const providers: borrow<Providers> = output.providers;
    const links = resolveLinks(program, providers, options.links);
    if (is<Refusal>(links)) {
        return refused(links);
    }
    const problem = output.structs.resolve(program, options.classes, options.fields, selection, providers);
    if (problem !== null) {
        return refused(problem);
    }
    const structs: borrow<OutputStructs> = output.structs;
    const attributes = plan(program, selection, options);
    if (is<Refusal>(attributes)) {
        return refused(attributes);
    }
    const aliases = entryNames(program, selection.facts.entries, options.styleNames);
    if (is<Refusal>(aliases)) {
        return refused(aliases);
    }
    if (!validModulePrefix(options.modulePrefix)) {
        return refused(new Refusal("RUST_LINK", "Invalid private module prefix", null));
    }
    const bridges = uniformLinks(program, providers, options.links, links, options.bounds);
    const origins = new Definitions(program, selection);
    const needs = new Needs(program, selection);
    const language = new NativeForms(program);
    const requirements = new Requirements(program, selection, needs, move(bridges), language);
    const written = new WrittenDefinitions(program, selection, requirements);
    let ends = new EndPlan(program, selection);
    const reads = classReads(program, origins, structs.types, requirements.groups(), language.mixed);
    const rules = new NativeRequirements(origins, structs.types, written, language.mixed, reads);
    const families = new Families(program, ends, rules, requirements);
    let modules = new OutputModules(program, output, families, rootNames(aliases, structs, links), options);
    const names = itemNames(program, output, modules, families);
    const context = new EntryContext(options.test, move(names), options.styleNames, families);
    let layout = new Layout(program, move(attributes), context, selection, fieldsOf(options));
    selectFields(program, layout, structs);
    const bound =
        callbacks(program, layout, providers, links, options.links) ??
        checkArguments(program, layout, providers, structs, options.bounds);
    if (bound !== null) {
        return refused(bound);
    }
    let drafts = createList<Draft>();
    let manifest = new RustManifest(program.main !== null, createList<string>(), createList<RustExport>());
    let root = new Tree();
    root.preserveSpelling = !layout.styleNames;
    const missingDriver = driverCalls(root, new Forms(program, layout));
    if (missingDriver !== null) {
        return refused(missingDriver);
    }
    notices(root, program, layout);
    for (let i: uint32 = 0; i < providers.externals.count(); i += 1) {
        const id = providers.externals.at(i);
        const representative = requirements.groups().external(id);
        if (representative !== null && !representative.same(id)) {
            continue;
        }
        const reason = foreign(root, new Forms(program, layout), id, options, rowAt(links, i));
        if (reason !== null) {
            return refused(reason);
        }
    }
    callDemand(root.usage, program, layout, structs);
    let types = emitTypes(program, layout, structs, modules);
    if (is<Refusal>(types)) {
        return refused(types);
    }
    const missing = addModules(new Forms(program, layout), modules.files, root, manifest, drafts);
    if (missing !== null) {
        return refused(missing);
    }
    if (structs.exposed !== 0 || structs.sequences.count() !== 0) {
        manifest.types = exposeTypes(root, program, structs, layout, layout.selection.facts.names);
    }
    const issue = entriesOf(root, program, layout, manifest, aliases);
    if (issue !== null) {
        return refused(issue);
    }
    types.usage.include(root.usage);
    shareViews(types, root);
    const arrows = emitArrows(types, program, layout, structs);
    if (arrows !== null) {
        return refused(arrows);
    }
    // The complete set of uses is known only after the last routine and export.
    const references = new References(program, modules, output, layout);
    let files = createList<RustFile>();
    const count = rowCount(drafts);
    for (let i: uint32 = 0; i < count / 2; i += 1) {
        swapRows(drafts, i, count - 1 - i);
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        const file = rowAt(modules.files, i);
        appendRow(files, definitions(popRow(drafts), types, file.declarations, references, file.children));
    }
    if (types.items.count() !== 0 || types.queues.groups.count() !== 0) {
        addTypes(root, types, manifest, files, references);
    }
    const start = program.main === null ? "lib.rs" : "main.rs";
    appendRow(manifest.files, start);
    appendRow(files, printModule(root, types, start, "", root).finish(null, references));
    return new RustEmission(new RustProject(move(files), move(manifest)), null);
}

function addTypes(
    root: mut<Tree>,
    types: Tree,
    manifest: mut<RustManifest>,
    files: mut<List<RustFile>>,
    scopes: References,
): void {
    root.items.add(new Module("tsonic_types", "tsonic_types.rs"));
    appendRow(manifest.files, "tsonic_types.rs");
    appendRow(files, printModule(types, null, "tsonic_types.rs", "tsonic_types::", root).finish(null, scopes));
    const threads = printThreads(types, "tsonic_threads.rs", scopes);
    if (threads !== null) {
        root.moduleBoundary = true;
        root.items.add(new Module("tsonic_threads", "tsonic_threads.rs"));
        appendRow(manifest.files, "tsonic_threads.rs");
        appendRow(files, move(threads));
    }
}

function addModules(
    forms: Forms,
    selected: mut<List<OutputModule>>,
    root: mut<Tree>,
    manifest: mut<RustManifest>,
    files: mut<List<Draft>>,
): Refusal | null {
    let siblings = new RustNames();
    for (let i: uint32 = 0; i < rowCount(selected); i += 1) {
        const file = rowAt(selected, i);
        const tree = emitModule(forms.program, file, forms.layout);
        if (is<Refusal>(tree)) {
            return tree;
        }
        root.usage.include(tree.usage);
        shareViews(root, tree);
        const boundary = requiresBoundary(tree);
        if (boundary) {
            root.moduleBoundary = true;
        }
        if (unicodeModule(tree)) {
            root.unicodeModule = true;
        }
        const path: borrow<string> = file.path;
        const parent = file.parent;
        const relative = file.relative;
        appendRow(manifest.files, path);
        const draft = printModule(tree, null, path, concat(file.name, "::"), root);
        for (let j: uint32 = 0; j < rowCount(draft.body.applications); j += 1) {
            root.usage.name(rowAt(draft.body.applications, j));
        }
        appendRow(files, move(draft));
        if (parent === null || relative === null) {
            root.items.add(new Module(file.name, path));
        } else if (boundary) {
            const alias = siblings.moduleName("", relative.name, false, "ts0_boundary_", true);
            root.items.add(new Module(alias, path));
            let linked = new Module(relative.name, relative.path);
            linked.sibling = alias;
            appendRow(editRow(selected, parent).children, linked);
        } else {
            appendRow(editRow(selected, parent).children, relative);
        }
    }
    return null;
}

function notices(root: mut<Tree>, program: Program, layout: Layout): void {
    for (let i: uint32 = 0; i < rowCount(layout.attributes); i += 1) {
        const mark = rowAt(layout.attributes, i);
        if (mark.name === "notice") {
            root.items.add(
                new Notice(program.attributes.at(rowAt(layout.selection.facts.attributes, i)).label, mark.text),
            );
        }
    }
}

function selectFields(program: Program, layout: mut<Layout>, structs: OutputStructs): void {
    let numbered = zeros(program.types.count());
    for (let i: uint32 = 0; i < structs.types.count(); i += 1) {
        const type = structs.types.at(i);
        if (layout.stepGroup(type) !== null && layout.descendingField(type) === null) {
            numbered.replace(layout.families.groups().type(type).position, 1);
        }
    }
    for (let i: uint32 = 0; i < structs.types.count(); i += 1) {
        const type = structs.types.at(i);
        const fields = program.fieldsOf(type);
        if (fields === null || structs.path(i) !== "") {
            continue;
        }
        const step = numbered.at(layout.families.groups().type(type).position) !== 0;
        let words = new RustNames();
        if (!step) {
            for (let j: uint32 = 0; j < fields.count; j += 1) {
                words.reserve("", program.field(program.at(fields, j)).name);
            }
        }
        for (let j: uint32 = 0; j < fields.count; j += 1) {
            const name = program.field(program.at(fields, j)).name;
            const word = step
                ? localField(j)
                : words.styled("", name, valueWord(name, layout.styleNames), layout.styleNames ? "_field" : "Field");
            layout.fields.append(type, word);
        }
    }
}

function fieldsOf(options: RustOptions): List<FieldName> {
    let fields = createList<FieldName>();
    for (let i: uint32 = 0; i < rowCount(options.fields); i += 1) {
        const field = rowAt(options.fields, i);
        appendRow(fields, field);
    }
    return move(fields);
}

function plan(program: Program, selection: Selection, options: RustOptions): List<Mark> | Refusal {
    let attributes = createList<Mark>();
    for (let i: uint32 = 0; i < rowCount(selection.facts.attributes); i += 1) {
        const mark = resolved(program, options.markers, rowAt(selection.facts.attributes, i));
        if (is<Refusal>(mark)) {
            return mark;
        }
        appendRow(attributes, mark);
    }
    return move(attributes);
}

function describe(tree: Tree, program: Program, layout: Layout, entry: Entry, item: Export): RustExport {
    const instance: borrow<Instance> = program.instance(entry.instance);
    const boundary = item.boundary;
    const fails =
        boundary === null
            ? layout.selection.facts.failures.body(layout.selection.facts.bodies.instance(entry.instance))
            : boundary.fails || boundary.gate.waits;
    const waits = boundary !== null && boundary.gate.waits;
    let row = new RustExport(entry.name, program.module(entry.root).name, item.alias, fails, waits);
    row.task = !waits && program.types.kind(instance.signature.result).same(kindTask);
    const statements = new Statements();
    const blocks = new NestedBlocks(statements);
    for (let i: uint32 = 0; i < item.inputs.count; i += 1) {
        let writer = new Writer(blocks);
        writer.surface = true;
        printType(writer, tree, tree.types.at(tree.types.item(item.inputs, i)));
        appendRow(row.types, writer.finish());
    }
    return move(row);
}

function entryNames(program: Program, entries: List<Entry>, styleNames: boolean): List<string> | Refusal {
    let aliases = createList<string>();
    if (program.main !== null) {
        return move(aliases);
    }
    let functions = new Spellings(styleNames, false);
    let paths = new TextIndex(0xffff_fff0);
    let roots = createList<string>();
    let declarations = new TextIndex(0xffff_fff0);
    let spellings = createList<string>();
    for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
        const entry = rowAt(entries, i);
        const home = program.module(entry.root);
        const path = qualified(home.packageInstance, qualified(home.name, "", styleNames), styleNames);
        const key = paths.intern(path);
        const source = concat(home.packageInstance, concat("/", home.name));
        if (key === null) {
            return new Refusal("RUST_LINK", "Rust public module limit", null);
        }
        if (key === rowCount(roots)) {
            appendRow(roots, source);
        } else if (rowAt(roots, key) !== source) {
            const pair = concat(rowAt(roots, key), concat(" and ", source));
            return new Refusal("RUST_LINK", concat("Conflicting Rust public module paths for ", pair), null);
        }
        const declaration = declarations.intern(concat(path, valueWord(entry.name, styleNames)));
        if (declaration === null) {
            return new Refusal("RUST_LINK", "Rust public declaration limit", null);
        }
        if (declaration === rowCount(spellings)) {
            appendRow(spellings, entry.name);
        } else if (rowAt(spellings, declaration) !== entry.name) {
            const collision = concat(rowAt(spellings, declaration), concat(" and ", entry.name));
            return new Refusal("RUST_LINK", concat("Conflicting Rust public names for ", collision), null);
        }
        functions.add(entry.name, home);
    }
    for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
        const entry = rowAt(entries, i);
        appendRow(aliases, functions.get(entry.name, program.module(entry.root)));
    }
    return move(aliases);
}

function entriesOf(
    root: mut<Tree>,
    program: Program,
    layout: Layout,
    manifest: mut<RustManifest>,
    aliases: List<string>,
): Refusal | null {
    const main = program.main;
    if (main !== null) {
        const start = startModule(main, layout);
        root.items.add(start);
    } else {
        const entries: borrow<List<Entry>> = layout.selection.facts.entries;
        for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
            const entry = rowAt(entries, i);
            const alias = rowAt(aliases, i);
            const item = entryPoint(root, new Forms(program, layout), entry, alias);
            if (is<Refusal>(item)) {
                return item;
            }
            root.items.add(item);
            appendRow(manifest.exports, describe(root, program, layout, entry, item));
        }
    }
    return null;
}
