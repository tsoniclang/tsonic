import { selectFrame } from "../selection/runtime/frame.js";
import { replace } from "lang:storage";
import { executorClass } from "../selection/bounded.js";
import { executorInputs } from "../selection/runtime/executor.js";
import { reportSource } from "../printer/runtime/reports.js";
import { unsupportedWord } from "../selection/machine.js";
import type { ImplicitlyCopyable } from "@platform/core";
import { plainRows } from "../layout/plain.js";
import { rawSource } from "../printer/machine/pointer.js";
import { plainSource } from "../printer/plain.js";
import type { Struct } from "../tree/item.js";
import { foreignCalls } from "../printer/foreign.js";
import { nativeSymbols } from "../printer/symbol.js";
import { Notices } from "../printer/attribute.js";
import type { Tree } from "../tree/tree.js";
import type { Adapter } from "../tree/binding.js";
import { type Expression, Invoke } from "../tree/expression.js";
import { internal } from "../selection/diagnostic.js";
import { Id } from "@base/identity/id";
import type { ModuleKey } from "@source/project";
import type { PublicType, Publication } from "../tree/publication.js";
import { library } from "../printer/publication.js";
import { encoded } from "../selection/public/names.js";
import type { Selection } from "@program/targets/control/select";
import { applyAttributes } from "../selection/attributes.js";
import { runtimeFiles, needsFault } from "../runtime/files.js";
import { Runtime } from "../tree/catalog.js";
import { textData } from "../printer/machine/words.js";
import { messages } from "./messages.js";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import { Shapes } from "../layout/size.js";
import { Layout } from "../layout/layout.js";
import { printTypes, unionLoans } from "../printer/struct.js";
import { emitTypes } from "../emit/types/struct.js";
import { prepareShapes } from "../layout/shape.js";
import { publications } from "../selection/public/publication.js";
import type { Link } from "../selection/names.js";
import { buildAdapters, selectLinks } from "../selection/links.js";
import type { CSharpSelection } from "../selection/modules.js";
import { Alternatives } from "../layout/view.js";
import { emitModule, reserveModule } from "../emit/module.js";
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
    readonly executor: string;
    readonly waits: boolean;
    readonly fails: boolean;
    constructor(item: Publication, owner: string) {
        this.instance = item.root.instance;
        this.module = item.root.module;
        this.name = item.method;
        this.method = item.native;
        this.owner = owner;
        this.executor = item.executor;
        this.waits = item.waits;
        this.fails = item.fails;
    }
}

export class CSharpProject {
    readonly bindings: Link[];
    adapters: Adapter[];
    types: PublicType[];
    exports: Exported[];
    files: CSharpFile[];
    runtime: string[];
    constructor(runtime: owned<string[]>, bindings: owned<Link[]>) {
        this.bindings = move(bindings);
        this.types = [];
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
    const table = prepareShapes(program, selected, options.names.owners, options.names.declarations);
    const shapes = new Shapes(program, table, selected, options.names.owners, options.names.declarations);
    const links = selectLinks(shapes, options.names);
    if (is<Refusal>(links)) {
        return refused(links);
    }
    const wordIssue = unsupportedWord(shapes);
    if (wordIssue !== null) {
        return refused(wordIssue);
    }
    const space = "Tsonic.Exports." + (options.identity.isEmpty() ? "Unnamed" : "Package" + encoded(options.identity));
    let exports: Publication[] | Refusal =
        selection.main === null && !options.internalOnly ? publications(shapes, selected.facts.entries, space) : [];
    if (is<Refusal>(exports)) {
        return refused(exports);
    }
    let layout = new Layout(shapes, options.test);
    const driver = selected.facts.driver.executor;
    let executor = "";
    if (driver !== null) {
        const type = executorClass(program, layout);
        if (type === null) {
            const declaration = program.classLayout(driver);
            const site = declaration === null ? null : siteOf(program, declaration.origin);
            return refused(new Refusal("CSHARP_LINK", "Supply the selected executor's CLR class.", site));
        }
        executor = type;
    }
    layout.executor = executor;
    const adapters = buildAdapters(program, selected, layout, options.names, links);
    if (is<Refusal>(adapters)) {
        return refused(adapters);
    }
    const choices = new Alternatives(program, selected);
    let tree = reserveModule(program, choices, layout, options, selection.main);
    if (is<Refusal>(tree)) {
        return refused(tree);
    }
    tree.adapters = move(adapters);
    const frameIssue = selectFrame(program, selected, layout, tree, executor);
    if (frameIssue !== null) {
        return refused(frameIssue);
    }
    const handles = preparePublications(exports, layout, tree);
    let support = replace(layout.requests.runtime, new Runtime());
    let types = emitTypes(program, layout, support);
    layout.requests.runtime = move(support);
    const missing = emitModule(program, choices, layout, tree);
    if (missing !== null) {
        return refused(missing);
    }
    const root = tree.root;
    executorInputs(selected, executor, root !== null && !root.executor.isEmpty(), exports);
    if (types.len() !== layout.structs.len()) {
        return refused(internal("late aggregate layout", null));
    }
    const issue = applyAttributes(program, options, layout, tree, types);
    if (issue !== null) {
        return refused(issue);
    }
    let used = replace(layout.requests.runtime, new Runtime());
    used.bounded = options.nativeSources || selected.facts.driver.host !== null;
    if (used.boundary) {
        used.text = true;
    }
    if (selection.main !== null && selected.facts.failures.body(selection.main)) {
        used.faults = true;
    }
    if (layout.widths.contains(0)) {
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
    if (used.literals.len() !== 0) {
        project.files.push(new CSharpFile("generated/Data0.cs", textData(used.literals)));
    }
    if (used.managed || used.numbers || used.text || used.collections) {
        project.files.push(messages());
    }
    let symbols = new Symbols(tree, types, project.runtime.len() !== 0);
    symbols.sourceRoot = options.sourceRoot;
    if (!storage(project, layout, types, tree, used.pointerIdentity)) {
        return refused(new Refusal("CSHARP_LINK", "No concrete C# Plain layout for this pointer element.", null));
    }
    if (selection.main !== null) {
        project.files.push(startModule(symbols.method(selection.main), selected.facts.failures.body(selection.main)));
    }
    const report = reportSource(selected.facts.driver.host !== null, selected.facts.driver.claim !== null);
    if (!report.isEmpty()) {
        project.files.push(new CSharpFile("generated/Report.cs", report));
    }
    bridges(project, symbols, tree);
    const parts = printModule(symbols, tree, needsFault(used));
    writeParts(program, options, project, parts);
    writeTypes(project, layout, types, used.pointerIdentity);
    if (selection.main === null && !options.internalOnly) {
        const api = library(symbols, space, exports, new Notices(tree, types));
        publish(project, space, exports, api);
    }
    // Only the files selected above contribute to Tsonic.Runtime.
    if (used.bounded) {
        project.runtime.push("sharing/Bounded.cs");
    }
    project.adapters = replace(tree.adapters, []);
    return new CSharpEmission(move(project), null);
}

function writeTypes(project: mut<CSharpProject>, layout: Layout, types: Struct[], compare: boolean): void {
    const loans = unionLoans(types);
    if (!loans.isEmpty()) {
        project.files.push(new CSharpFile("generated/UnionLoans.cs", loans));
    }
    if (!layout.rawAddress && types.len() === 0 && layout.widths.len() === 0) {
        return;
    }
    const source = printTypes(types, layout.widths, layout.rawAddress, layout.shapes.table.addressed.origin, compare);
    const header = programScope(project.runtime.len() !== 0);
    project.files.push(new CSharpFile("generated/Types0.cs", header + source));
}

// A provider range that one of its calls keeps past the statement borrows through a memory manager.
function retainRanges(tree: mut<Tree>): void {
    let ranges = new Map<uint32, uint32>();
    for (let i: uint32 = 0; i < tree.adapters.len(); i += 1) {
        const row: borrow<Adapter> = tree.adapters[i];
        if (row.access === "raw" && (row.operation === "View" || row.operation === "Edit")) {
            ranges.set(row.id, i);
        }
    }
    if (ranges.len() === 0) {
        return;
    }
    let kept = new Set<uint32>();
    for (const method of tree.methods) {
        for (const call of method.nativeCalls) {
            const value: borrow<Expression> = method.expressions[call];
            if (is<Invoke>(value) && !value.callOnly) {
                const index = ranges.get(value.method);
                if (index !== null) {
                    kept.insert(index);
                }
            }
        }
    }
    for (const index of kept) {
        tree.adapters[index].retainedRange = true;
    }
}

function storage(
    project: mut<CSharpProject>,
    layout: Layout,
    types: Struct[],
    tree: mut<Tree>,
    compare: boolean,
): boolean {
    if (!layout.rawAddress) {
        return true;
    }
    const rows = plainRows(layout, types);
    if (rows === null) {
        return false;
    }
    if (rows.len() === 0) {
        return true;
    }
    project.files.push(new CSharpFile("generated/RawLayouts.cs", plainSource(rows)));
    retainRanges(tree);
    const raw = rawSource(tree.adapters, rows, compare);
    if (!raw.isEmpty()) {
        project.files.push(new CSharpFile("generated/RawStorage.cs", raw));
    }
    return true;
}

function bridges(project: mut<CSharpProject>, symbols: Symbols, tree: Tree): void {
    const stubs = nativeSymbols(symbols, tree.methods);
    if (!stubs.isEmpty()) {
        project.files.push(new CSharpFile("generated/NativeSymbols.cs", stubs));
    }
    const imports = foreignCalls(tree.adapters);
    if (!imports.isEmpty()) {
        project.files.push(new CSharpFile("generated/ForeignCalls.cs", imports));
    }
}

function publish(project: mut<CSharpProject>, space: string, exports: Publication[], api: string): void {
    let seen = new Set<string>();
    for (const item of exports) {
        for (const type of item.types) {
            if (seen.insert(type.name)) {
                project.types.push(type.copy());
            }
        }
        project.exports.push(new Exported(item, space + "." + item.owner));
    }
    project.files.push(new CSharpFile("generated/Exports.cs", api));
}

function publicRuntime(exports: Publication[], used: mut<Runtime>): void {
    for (const row of exports) {
        if (row.waits) {
            used.publications = true;
            used.tasks = true;
        }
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
            layout.policies.insert(output);
        }
        for (const input of publication.inputs) {
            const handle = input.handleId;
            if (handle !== null) {
                handles = true;
                layout.policies.insert(handle);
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
    project.runtime.push("storage/Handles.cs");
    for (const row of exports) {
        for (const type of row.types) {
            if (type.category === "reference") {
                project.runtime.push("storage/ReferenceHandles.cs");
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
        if (part.lines.len() === 0 && part.members.len() === 0) {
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
        project.files.push(new CSharpFile("generated/" + name + ".cs", part.text(project.runtime.len() !== 0)));
    }
}
