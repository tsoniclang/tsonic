import type { ImplicitlyCopyable } from "@platform/core";
import type { Reports } from "../selection/runtime/reports.js";
import { plainRows } from "../layout/plain.js";
import { rawSource } from "../printer/pointer.js";
import { plainSource } from "../printer/plain.js";
import type { Struct } from "../tree/item.js";
import { reportSource } from "../printer/runtime/reports.js";
import { installedBroker, installedOffer } from "../printer/runtime/executor.js";
import { retained } from "../emit/slots/retained.js";
import { foreignCalls } from "../printer/foreign.js";
import { nativeSymbols } from "../printer/symbol.js";
import { Notices } from "../printer/attribute.js";
import type { Tree } from "../tree/tree.js";
import type { Adapter } from "../tree/binding.js";
import { internal } from "../selection/diagnostic.js";
import { Id } from "@base/identity/id";
import type { ModuleKey } from "@source/project";
import type { PublicType, Publication } from "../tree/publication.js";
import { library } from "../printer/publication.js";
import { encoded } from "../selection/public-names.js";
import type { Selection } from "@program/targets/selection/selection";
import { applyAttributes } from "../selection/attributes.js";
import { runtimeFiles, needsFault } from "../runtime/files.js";
import { Runtime } from "../runtime/catalog.js";
import { textData } from "../printer/words.js";
import { messages } from "./messages.js";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import { Shapes } from "../layout/size.js";
import { Layout } from "../layout/layout.js";
import { printTypes, unionLoans } from "../printer/struct.js";
import { emitTypes } from "../emit/types/struct.js";
import { prepareShapes } from "../layout/shape.js";
import { publications } from "../selection/publication.js";
import type { Link } from "../selection/names.js";
import { buildAdapters, selectLinks } from "../selection/links.js";
import type { CSharpSelection } from "../selection/modules.js";
import { emitModule, reserveModule, selectMembers } from "../emit/module.js";
import { programScope, type Part, printModule } from "../printer/module.js";
import type { CSharpOptions } from "../selection/options.js";
import { CSharpFile } from "./files.js";
import { Symbols } from "../printer/types.js";
import { startModule } from "./start.js";

export class Exported implements ImplicitlyCopyable {
    readonly instance: string;
    readonly module: string;
    readonly name: string;
    readonly method: string;
    readonly owner: string;
    readonly waits: boolean;
    readonly fails: boolean;
    constructor(item: Publication, owner: string) {
        this.instance = item.root.instance;
        this.module = item.root.module;
        this.name = item.method;
        this.method = item.native;
        this.owner = owner;
        this.waits = item.waits;
        this.fails = item.fails;
    }
}

export class CSharpProject {
    readonly bindings: Link[];
    adapters: Adapter[];
    host: string | null;
    types: PublicType[];
    exports: Exported[];
    files: CSharpFile[];
    runtime: string[];
    constructor(runtime: owned<string[]>, bindings: owned<Link[]>) {
        this.bindings = move(bindings);
        this.types = [];
        this.host = null;
        this.adapters = [];
        this.exports = [];
        this.files = [];
        this.runtime = move(runtime);
    }
}

export class CSharpEmission {
    readonly project: CSharpProject | null;
    readonly diagnostic: Refusal | null;

    constructor(project: owned<CSharpProject | null>, diagnostic: Refusal | null) {
        this.project = move(project);
        this.diagnostic = diagnostic;
    }
}

function refused(diagnostic: Refusal): CSharpEmission {
    return new CSharpEmission(null, diagnostic);
}

export function emitProject(program: Program, options: CSharpOptions, selection: CSharpSelection): CSharpEmission {
    const selected: borrow<Selection> = selection.selected;
    const links = selectLinks(program, selected, options.names);
    if (is<Refusal>(links)) {
        return refused(links);
    }
    const table = prepareShapes(program, selected, options.names.owners, options.names.declarations);
    const shapes = new Shapes(program, table, selected, options.names.owners, options.names.declarations);
    const space = "Tsonic.Exports." + (options.identity.isEmpty ? "Unnamed" : "Package" + encoded(options.identity));
    let exports: Publication[] | Refusal =
        selection.main === null && !options.internalOnly ? publications(shapes, selected.entries, space) : [];
    if (is<Refusal>(exports)) {
        return refused(exports);
    }
    let layout = new Layout(shapes, options.test, options.sourceRoot);
    const adapters = buildAdapters(program, layout, options.names, links);
    if (is<Refusal>(adapters)) {
        return refused(adapters);
    }
    let tree = reserveModule(program, selected, layout);
    if (is<Refusal>(tree)) {
        return refused(tree);
    }
    tree.adapters = move(adapters);
    const handles = preparePublications(exports, layout, tree);
    let types = emitTypes(program, layout);
    const missing = emitModule(program, selected, layout, tree);
    if (missing !== null) {
        return refused(missing);
    }
    if (types.count !== layout.structs.count) {
        return refused(internal("late aggregate layout", null));
    }
    const invalid = retained(program, tree, types, exports);
    if (invalid !== null) {
        return refused(invalid);
    }
    const issue = applyAttributes(program, options, layout, tree, types);
    if (issue !== null) {
        return refused(issue);
    }
    selectMembers(selected, tree, selection.main);
    let used = new Runtime();
    used.bounded = options.nativeSources;
    used.include(tree, types);
    if ((selection.main !== null && selected.driver.start === null) || layout.hosted.count !== 0) {
        used.tasks = true;
    }
    if (layout.widths.has(0)) {
        used.collections = true;
    }
    publicRuntime(exports, used);
    if (selection.main === null && used.text) {
        used.boundary = true;
    }
    if (handles) {
        used.records = true;
        used.objects = true;
    }
    let project = new CSharpProject(runtimeFiles(used), move(links));
    if (handles) {
        addHandles(project, exports);
    }
    if (used.literals.count !== 0) {
        project.files.add(new CSharpFile("generated/Data0.cs", textData(used.literals)));
    }
    if (used.managed || used.numbers || used.text || used.collections) {
        project.files.add(messages());
    }
    let symbols = new Symbols(tree, types, project.runtime.count !== 0);
    if (!storage(project, layout, types, tree, used.pointerIdentity)) {
        return refused(new Refusal("CSHARP_LINK", "No concrete C# Plain layout for this pointer element.", null));
    }
    const support = providers(project, symbols, tree, used, options);
    if (support !== null) {
        return refused(support);
    }
    if (selection.main !== null) {
        project.files.add(startModule(symbols.method(selection.main), selection.waits, selected.driver.start !== null));
    }
    bridges(project, symbols, tree);
    const parts = printModule(symbols, tree, needsFault(used));
    writeParts(program, options, project, parts);
    writeTypes(project, layout, types, used.pointerIdentity);
    if (selection.main === null && !options.internalOnly) {
        const api = library(symbols, space, exports, layout.hosted, new Notices(tree, types));
        publish(project, space, exports, layout.hosted, api);
    }
    project.adapters = replace(tree.adapters, []);
    return new CSharpEmission(move(project), null);
}

function writeTypes(project: mut<CSharpProject>, layout: Layout, types: Struct[], compare: boolean): void {
    const loans = unionLoans(types);
    if (!loans.isEmpty) {
        project.files.add(new CSharpFile("generated/UnionLoans.cs", loans));
    }
    if (!layout.rawAddress && types.count === 0 && layout.widths.count === 0) {
        return;
    }
    const source = printTypes(types, layout.widths, layout.rawAddress, layout.shapes.table.addressed, compare);
    const header = programScope(project.runtime.count !== 0);
    project.files.add(new CSharpFile("generated/Types0.cs", header + source));
}

function storage(project: mut<CSharpProject>, layout: Layout, types: Struct[], tree: Tree, compare: boolean): boolean {
    if (!layout.rawAddress) {
        return true;
    }
    const rows = plainRows(layout, types, tree.adapters);
    if (rows === null) {
        return false;
    }
    if (rows.count === 0) {
        return true;
    }
    project.files.add(new CSharpFile("generated/RawLayouts.cs", plainSource(rows)));
    const raw = rawSource(tree.adapters, rows, compare);
    if (!raw.isEmpty) {
        project.files.add(new CSharpFile("generated/RawStorage.cs", raw));
    }
    return true;
}

function providers(
    project: mut<CSharpProject>,
    symbols: Symbols,
    tree: Tree,
    used: Runtime,
    options: CSharpOptions,
): Refusal | null {
    const failure: borrow<Reports | null> = options.reports;
    const report =
        failure === null
            ? reportSource(symbols, tree.adapters, null)
            : reportSource(symbols, tree.adapters, failure.binding);
    if (!report.isEmpty) {
        project.files.add(new CSharpFile("generated/Report.cs", report));
    }
    const events = options.events;
    if (events !== null) {
        const binding = installedOffer(symbols, tree, events.eventOwner.position, events.offer.position);
        if (binding === null) {
            return internal("selected failure dispatcher", null);
        }
        if (!binding.isEmpty) {
            project.files.add(new CSharpFile("generated/Dispatch.cs", binding));
        }
    }
    const broker = options.broker;
    if (broker !== null) {
        const binding = installedBroker(symbols, tree, broker.readyWhile.position, broker.calls());
        if (binding === null) {
            return internal("selected broker identities", null);
        }
        if (!binding.isEmpty) {
            project.files.add(new CSharpFile("generated/Broker.cs", binding));
        }
    }
    return null;
}

function bridges(project: mut<CSharpProject>, symbols: Symbols, tree: Tree): void {
    const stubs = nativeSymbols(symbols, tree.methods);
    if (!stubs.isEmpty) {
        project.files.add(new CSharpFile("generated/NativeSymbols.cs", stubs));
    }
    const imports = foreignCalls(tree.adapters);
    if (!imports.isEmpty) {
        project.files.add(new CSharpFile("generated/ForeignCalls.cs", imports));
    }
}

function publish(
    project: mut<CSharpProject>,
    space: string,
    exports: Publication[],
    hosted: Set<uint32>,
    api: string,
): void {
    if (hosted.count !== 0) {
        project.host = space + ".Host";
        project.runtime.add("async/Host.cs");
        project.runtime.add("async/Publication.cs");
    }
    let seen = new Set<string>();
    for (const item of exports) {
        for (const type of item.types) {
            if (seen.add(type.name)) {
                project.types.add(type.copy());
            }
        }
        project.exports.add(new Exported(item, space + "." + item.owner));
    }
    project.files.add(new CSharpFile("generated/Exports.cs", api));
}

function publicRuntime(exports: Publication[], used: mut<Runtime>): void {
    for (const row of exports) {
        used.published(row.result);
        for (const shape of row.shapes) {
            for (const field of shape.fields) {
                used.published(field);
            }
        }
        for (const input of row.inputs) {
            used.published(input);
        }
    }
}

function preparePublications(exports: Publication[], layout: mut<Layout>, tree: mut<Tree>): boolean {
    let handles = false;
    for (const publication of exports) {
        const output = publication.result.handleId;
        if (output !== null) {
            handles = true;
            layout.policies.add(output);
        }
        for (const input of publication.inputs) {
            const handle = input.handleId;
            if (handle !== null) {
                handles = true;
                layout.policies.add(handle);
            }
            const id = input.callback;
            if (id !== null) {
                tree.hosts.set(id, input);
            }
        }
    }
    return handles;
}

function addHandles(project: mut<CSharpProject>, exports: Publication[]): void {
    project.runtime.add("storage/Handles.cs");
    for (const row of exports) {
        for (const type of row.types) {
            if (type.category === "reference") {
                project.runtime.add("storage/ReferenceHandles.cs");
                return;
            }
        }
    }
}

function writeParts(program: Program, options: CSharpOptions, project: mut<CSharpProject>, parts: Part[]): void {
    let single = true;
    let found = false;
    for (const part of parts) {
        if (part.sites) {
            continue;
        }
        if (found) {
            single = false;
        }
        found = true;
    }
    for (const part of parts) {
        if (part.lines.count === 0 && part.members.count === 0) {
            continue;
        }
        const source = part.source;
        let name = part.sites ? "Sites" : "M0";
        if (source !== null && !single) {
            const row = program.module(new Id<ModuleKey>(source));
            const hash: borrow<((text: string) => string) | null> = options.digest;
            name = hash === null ? `Module${source}` : "M_" + hash(row.packageInstance + "\u0000" + row.name);
        }
        if (part.index !== 0) {
            name += `_${part.index}`;
        }
        project.files.add(new CSharpFile("generated/" + name + ".cs", part.text(project.runtime.count !== 0)));
    }
}
