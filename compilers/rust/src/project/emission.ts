import type { OutputStructs } from "../selection/structs.js";
import { exposeTypes, Spellings } from "./exposure.js";
import type { Instance } from "@core/bodies/function";
import { kindTask } from "@types/domains/domains";
import type { Entry } from "@program/rows/boundary";
import { StaticValue, type Export } from "../tree/item.js";
import { printType } from "../printer/types.js";
import { Writer } from "../printer/writer.js";
import { type FieldName, localField } from "../layout/class.js";
import type { Report } from "../selection/report.js";
import { faultOf } from "./report.js";
import { printFault } from "../printer/report.js";
import { callbacks } from "../selection/once.js";
import { checkArguments } from "../selection/arguments.js";
import { type borrow, is, move, type mut, type owned, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { patterns } from "../emit/values/pattern.js";
import { foreign } from "../emit/adapters/foreign.js";
import { Refusal } from "@program/targets/refusal";
import { descendingField } from "../emit/releases/step.js";
import { emitTypes } from "../emit/types/struct.js";
import type { Mark } from "../tree/attribute.js";
import { resolved } from "../layout/attributes.js";
import { EntryContext, Layout } from "../layout/layout.js";
import { emitModule } from "../emit/module.js";
import { concat } from "../platform/format.js";
import { printModule, unicodeModule } from "../printer/module.js";
import type { Selection } from "@program/targets/selection/selection";
import { iteratorSites, type Providers, resolveLinks } from "../selection/links.js";
import { type Selected, selectExports } from "../selection/exports.js";
import { filePath, OutputModules, type OutputModule, rootNames } from "../selection/modules.js";
import type { RustOptions } from "../selection/options.js";
import { entryPoint } from "../emit/adapters/entry.js";
import { Forms } from "../emit/types/typing.js";
import { WorkerEntries, Driver, DriverCall, DriverEntries, Module, Notice, Subscription } from "../tree/item.js";
import { Tree } from "../tree/tree.js";
import { RustFile } from "./files.js";
import { RustExport, RustManifest } from "./manifest.js";
import { startModule } from "./start.js";
import type { InstanceId } from "@core/storage/key";
import type { ExecutorPlan } from "@program/targets/selection/executor";
import { optionalPayload } from "@program/types/type-contents";
import { arrowPath, publicIdentifier, validModulePrefix } from "../selection/names.js";
import { routinePath, itemNames } from "../selection/members.js";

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

export function emitProject(program: Program, options: RustOptions): RustEmission {
    let output = selectExports(program, options);
    if (is<Refusal>(output)) {
        return refused(output);
    }
    return emitSelected(program, options, output);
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
    const aliases = entryNames(program, selection.entries);
    if (!validModulePrefix(options.modulePrefix)) {
        return refused(new Refusal("RUST_LINK", "Invalid private module prefix", null));
    }
    const modules = new OutputModules(program, selection, rootNames(aliases, structs, links), options.modulePrefix);
    const names = itemNames(program, output, modules);
    const context = new EntryContext(
        program,
        options.test,
        options.loops,
        iteratorSites(links, options.links, providers),
        move(names),
    );
    let layout = new Layout(program, move(attributes), context, selection, fieldsOf(options));
    selectFields(program, layout, structs, output.report);
    const executor = selectedExecutor(program, layout, options.executor);
    const bound =
        callbacks(program, layout, providers, links, options.links) ??
        checkArguments(program, layout, providers, structs, options.bounds);
    if (bound !== null) {
        return refused(bound);
    }
    let types = emitTypes(program, layout, structs);
    if (is<Refusal>(types)) {
        return refused(types);
    }
    recordLazy(layout, types);
    let files = createList<RustFile>();
    let manifest = new RustManifest(program.main !== null, createList<string>(), createList<RustExport>());
    let root = rootOf(layout, output.idle);
    const report = output.report;
    if (report !== null) {
        const fault = faultOf(program, layout, report);
        if (fault === null) {
            return refused(new Refusal("RUST_LINK", "Incompatible native failure detail", null));
        }
        appendRow(files, new RustFile("fault.rs", printFault(fault), "", root, root));
        appendRow(manifest.files, "fault.rs");
        types.fault = move(fault);
    }
    if (executor !== null) {
        const driver = driverOf(layout, executor);
        if (driver === null) {
            return refused(new Refusal("RUST_LINK", "Incompatible executor callback representation", null));
        }
        root.driver = driver;
        root.usage.store(driver.resume);
        root.usage.store(driver.end);
        const wait = driver.subscription;
        if (wait !== null) {
            root.usage.store(wait.deliver);
        }
        root.application = layout.application;
    }
    const invalid = detailIssue(program, providers, report);
    if (invalid !== null) {
        return refused(invalid);
    }
    notices(root, program, layout);
    for (let i: uint32 = 0; i < providers.externals.count(); i += 1) {
        const reason = foreign(
            root,
            new Forms(program, layout),
            providers.externals.at(i),
            options.links,
            rowAt(links, i),
        );
        if (reason !== null) {
            return refused(reason);
        }
    }
    const missing = addModules(new Forms(program, layout), modules.files, root, manifest, files);
    if (missing !== null) {
        return refused(missing);
    }
    if (structs.exposed !== 0 || structs.sequences.count() !== 0) {
        manifest.types = exposeTypes(root, program, structs, layout, layout.selection.names);
    }
    types.usage.privateTypes = program.main !== null;
    types.usage.include(root.usage);
    patterns(root, types, program);
    if (types.items.count() !== 0) {
        addTypes(root, types, manifest, files);
    }
    const issue = entriesOf(root, program, layout, manifest, aliases);
    if (issue !== null) {
        return refused(issue);
    }
    const start = program.main === null ? "lib.rs" : "main.rs";
    appendRow(manifest.files, start);
    appendRow(files, new RustFile(start, printModule(root, types), "", root, root));
    return new RustEmission(new RustProject(move(files), move(manifest)), null);
}

function addTypes(root: mut<Tree>, types: Tree, manifest: mut<RustManifest>, files: mut<List<RustFile>>): void {
    root.items.add(new Module("tsonic_types", "tsonic_types.rs"));
    appendRow(manifest.files, "tsonic_types.rs");
    appendRow(files, new RustFile("tsonic_types.rs", printModule(types, null), "tsonic_types::", types, root));
}

function addModules(
    forms: Forms,
    selected: List<OutputModule>,
    root: mut<Tree>,
    manifest: mut<RustManifest>,
    files: mut<List<RustFile>>,
): Refusal | null {
    for (let i: uint32 = 0; i < rowCount(selected); i += 1) {
        const file = rowAt(selected, i);
        const tree = emitModule(forms.program, file, forms.layout);
        if (is<Refusal>(tree)) {
            return tree;
        }
        root.usage.include(tree.usage);
        if (unicodeModule(tree)) {
            root.unicodeModule = true;
        }
        patterns(root, tree, forms.program);
        const path = filePath(file.id);
        root.items.add(new Module(file.name, path));
        appendRow(manifest.files, path);
        appendRow(files, new RustFile(path, printModule(tree, null), concat(file.name, "::"), tree, root));
    }
    return null;
}

function detailIssue(program: Program, providers: Providers, report: Report | null): Refusal | null {
    for (let i: uint32 = 0; i < providers.externals.count(); i += 1) {
        const row = program.external(providers.externals.at(i));
        if ((row.rules.effects.runtime ?? "") !== "failure.detail") {
            continue;
        }
        const payload = optionalPayload(program, row.signature.result);
        if (report === null || payload === null || !payload.same(report.detail)) {
            return new Refusal("RUST_LINK", "Incompatible failure.detail payload", null);
        }
    }
    return null;
}

function selectedExecutor(program: Program, layout: mut<Layout>, plan: ExecutorPlan | null): ExecutorPlan | null {
    if (layout.selection.driver.start !== null || layout.selection.driver.executor !== null) {
        return null;
    }
    if (plan === null || !layout.selection.index.body(layout.selection.bodies.instance(plan.run))) {
        return null;
    }
    layout.application = program.main !== null;
    layout.environments.driver(program, layout.selection, plan, layout.releasing);
    return plan;
}

function rootOf(layout: Layout, idle: InstanceId | null): Tree {
    let root = new Tree();
    if (idle !== null) {
        root.idle = driverCall(layout, idle);
    }
    return move(root);
}

function driverCall(layout: Layout, id: InstanceId): DriverCall {
    return new DriverCall(
        routinePath(layout.routines.at(id)),
        layout.selection.failures.body(layout.selection.bodies.instance(id)),
    );
}

function driverOf(layout: Layout, plan: ExecutorPlan): Driver | null {
    if (!layout.environments.typed(plan.resumeType) || !layout.environments.typed(plan.endType)) {
        return null;
    }
    const entries = new DriverEntries(
        driverCall(layout, plan.enter),
        driverCall(layout, plan.stop),
        driverCall(layout, plan.port),
        driverCall(layout, plan.post),
        driverCall(layout, plan.run),
    );
    let wait: Subscription | null = null;
    if (layout.selection.index.body(layout.selection.bodies.instance(plan.subscribe))) {
        if (!layout.environments.typed(plan.registerType) || !layout.environments.typed(plan.deliverType)) {
            return null;
        }
        wait = new Subscription(
            driverCall(layout, plan.current),
            driverCall(layout, plan.subscribe),
            driverCall(layout, plan.cancel),
            arrowPath(plan.registerType),
            arrowPath(plan.deliverType),
        );
    }
    let driver = new Driver(
        entries,
        layout.structs.path(plan.portType),
        arrowPath(plan.resumeType),
        arrowPath(plan.endType),
        wait,
    );
    if (layout.selection.index.body(layout.selection.bodies.instance(plan.worker))) {
        driver.pool = new WorkerEntries(driverCall(layout, plan.current), driverCall(layout, plan.worker));
    }
    return driver;
}

function notices(root: mut<Tree>, program: Program, layout: Layout): void {
    for (let i: uint32 = 0; i < rowCount(layout.attributes); i += 1) {
        const mark = rowAt(layout.attributes, i);
        if (mark.name === "notice") {
            root.items.add(new Notice(program.attributes.at(rowAt(layout.selection.attributes, i)).label, mark.text));
        }
    }
}

function recordLazy(layout: mut<Layout>, types: Tree): void {
    for (let i: uint32 = 0; i < types.items.count(); i += 1) {
        const item = types.items.row(i);
        if (is<StaticValue>(item) && item.lazy) {
            layout.lazyConstants.replace(item.index, 1);
        }
    }
}

function selectFields(program: Program, layout: mut<Layout>, structs: OutputStructs, report: Report | null): void {
    for (let i: uint32 = 0; i < structs.types.count(); i += 1) {
        const type = structs.types.at(i);
        const fields = program.fieldsOf(type);
        if (fields === null || structs.path(i) !== "") {
            continue;
        }
        const fault = report !== null && report.supplies(program, type);
        const step = layout.releasing.group(type) !== null && descendingField(program, layout, type) === null;
        for (let j: uint32 = 0; j < fields.count; j += 1) {
            const name = program.field(program.at(fields, j)).name;
            const offered = report !== null && report.type.same(type) && j === 2;
            const word = offered ? "offered" : fault || step ? localField(j) : publicIdentifier(name);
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
    for (let i: uint32 = 0; i < rowCount(selection.attributes); i += 1) {
        const mark = resolved(program, options.markers, rowAt(selection.attributes, i));
        if (is<Refusal>(mark)) {
            return mark;
        }
        appendRow(attributes, mark);
    }
    for (let i: uint32 = 0; i < rowCount(options.loops); i += 1) {
        if (rowAt(options.loops, i) >= program.externals()) {
            return new Refusal("RUST_LINK", "Unknown external site for loop registration", null);
        }
    }
    return move(attributes);
}

function describe(tree: Tree, program: Program, layout: Layout, entry: Entry, item: Export): RustExport {
    const instance: borrow<Instance> = program.instance(entry.instance);
    const boundary = item.boundary;
    const fails =
        boundary === null
            ? layout.selection.failures.body(layout.selection.bodies.instance(entry.instance))
            : boundary.fails || boundary.gate.site !== null;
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

function entryNames(program: Program, entries: List<Entry>): List<string> {
    let aliases = createList<string>();
    if (program.main !== null) {
        return move(aliases);
    }
    let functions = new Spellings();
    for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
        const entry = rowAt(entries, i);
        functions.add(entry.name, program.module(entry.root));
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
        const start = startModule(program, main, layout);
        if (start.mode === "task") {
            root.usage.wait = true;
        }
        root.items.add(start);
    } else {
        const entries: borrow<List<Entry>> = layout.selection.entries;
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
