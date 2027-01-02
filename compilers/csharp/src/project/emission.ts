import { Id } from "@base/identity/id";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Definitions } from "@program/targets/definitions";
import { Requirements } from "@program/targets/needs/carry";
import { Needs } from "@program/targets/needs/sites";
import { WrittenDefinitions } from "@program/targets/needs/supply";
import type { Selection } from "@program/targets/publication/select";
import { Refusal, siteOf } from "@program/targets/refusal";
import type { TypeNames } from "@program/types/public-names";
import type { ModuleKey } from "@source/project";
import type { Types } from "@types/formation/formation";
import { ConstructorType, type TypeId, type TypeRow } from "@types/rows/type-rows";
import { emitModule, reserveModule } from "../emit/module.js";
import { answers } from "../emit/types/answer.js";
import { emitTypes } from "../emit/types/struct.js";
import { pointerWords } from "../layout/carrier.js";
import { CSharpLanguage } from "../layout/generic/answers.js";
import { reservedProduct } from "../layout/generic/naming.js";
import { Operations } from "../layout/generic/operation.js";
import { GenericSources } from "../layout/generic/sources.js";
import { Layout } from "../layout/layout.js";
import { plainRows } from "../layout/plain.js";
import { className, title } from "../layout/platform.js";
import { onlyNamed, prepareShapes } from "../layout/shape.js";
import { Shapes, type Variants } from "../layout/size.js";
import { aggregateType } from "../layout/typing.js";
import { Alternatives } from "../layout/view.js";
import { Notices } from "../printer/attribute.js";
import { foreignCalls } from "../printer/foreign.js";
import { rawSource } from "../printer/machine/pointer.js";
import { type Part, printModule, programScope } from "../printer/module.js";
import { plainSource } from "../printer/plain.js";
import { library } from "../printer/publication.js";
import { functionClasses } from "../printer/runtime/callable.js";
import { reportSource } from "../printer/runtime/reports.js";
import { printLayouts, printLengths, printType, unionLoans } from "../printer/struct.js";
import { nativeSymbols } from "../printer/symbol.js";
import { Symbols } from "../printer/types.js";
import { runtimeFiles } from "../runtime/files.js";
import { applyAttributes } from "../selection/attributes.js";
import { executorClass } from "../selection/bounded.js";
import { internal } from "../selection/diagnostic.js";
import { buildAdapters, selectLinks } from "../selection/links.js";
import { unsupportedWord } from "../selection/machine.js";
import type { CSharpSelection } from "../selection/modules.js";
import type { Link } from "../selection/names.js";
import type { CSharpOptions } from "../selection/options.js";
import { packageSpace } from "../selection/public/names.js";
import { publications } from "../selection/public/publication.js";
import { executorInputs } from "../selection/runtime/executor.js";
import { selectFrame } from "../selection/runtime/frame.js";
import type { Applied } from "../tree/applied.js";
import type { Adapter, PlainRow } from "../tree/binding.js";
import { Callables } from "../tree/callable.js";
import { Runtime } from "../tree/catalog.js";
import { distinct, identifierKey, type Struct } from "../tree/item.js";
import type { Publication, PublicType } from "../tree/publication.js";
import type { Routine } from "../tree/routine.js";
import { type Member, SourceFiles, type Tree } from "../tree/tree.js";
import { CSharpFile } from "./files.js";
import { messages } from "./messages.js";
import { startModule } from "./start.js";
import { replace } from "lang:storage";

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

// The CLR class of the executor that the program selected.
function driverClass(program: Program, layout: mut<Layout>, driver: TypeId): string | Refusal {
    const type = executorClass(program, layout);
    if (type !== null) {
        return type;
    }
    const declaration = program.classLayout(driver);
    const site = declaration === null ? null : siteOf(program, declaration.origin);
    return new Refusal("CSHARP_LINK", "Supply the selected executor's CLR class.", site);
}

function writtenStructs(layout: Layout, tree: mut<Tree>): void {
    for (const id of layout.structs) {
        if (onlyNamed(layout.shapes, id)) {
            continue;
        }
        tree.structs.set(id.position, aggregateType(layout.shapes, id));
    }
}

// The files beside the modules of the author.
function ownFiles(project: mut<CSharpProject>, selected: Selection, symbols: Symbols, tree: Tree): void {
    const report = reportSource(selected.facts.driver.host !== null, selected.facts.driver.claim !== null);
    if (!report.isEmpty()) {
        project.files.push(new CSharpFile("generated/Report.cs", report));
    }
    bridges(project, symbols, tree);
    const classes = functionClasses(symbols.callables);
    if (!classes.isEmpty()) {
        project.files.push(new CSharpFile("generated/Functions.cs", classes));
    }
}

export function emitProject(program: Program, options: CSharpOptions, selection: CSharpSelection): CSharpEmission {
    const selected: borrow<Selection> = selection.selected;
    const natives = new Operations(program);
    const needs = new Needs(program, selected);
    const definitions = new Definitions(program, selected);
    const language = new CSharpLanguage(program, selected, needs, definitions, natives);
    const requirements = new Requirements(program, selected, needs, natives.forms(program), language);
    const written = new WrittenDefinitions(program, selected, requirements);
    const sources = new GenericSources(program, definitions, natives, requirements, written);
    const table = prepareShapes(
        sources,
        selected,
        options.names.owners,
        options.names.declarations,
        options.styleNames,
    );
    const shapes = new Shapes(program, table, selected, options.names.owners, options.names.declarations);
    const links = selectLinks(shapes, options.names);
    if (is<Refusal>(links)) {
        return refused(links);
    }
    const wordIssue = unsupportedWord(shapes);
    if (wordIssue !== null) {
        return refused(wordIssue);
    }
    const space = packageSpace(options.identity, options.styleNames);
    let exports: Publication[] | Refusal =
        selection.main === null && !options.internalOnly ? publications(shapes, selected.facts.entries, space) : [];
    if (is<Refusal>(exports)) {
        return refused(exports);
    }
    let layout = new Layout(shapes, options.test);
    const driver = selected.facts.driver.executor;
    const executor = driver === null ? "" : driverClass(program, layout, driver);
    if (is<Refusal>(executor)) {
        return refused(executor);
    }
    layout.executor = executor;
    const adapters = buildAdapters(program, selected, layout, options.names, links);
    if (is<Refusal>(adapters)) {
        return refused(adapters);
    }
    const choices = new Alternatives(selected);
    let tree = reserveModule(program, choices, layout, options, selection.main);
    if (is<Refusal>(tree)) {
        return refused(tree);
    }
    tree.adapters = move(adapters);
    const frameIssue = selectFrame(program, selected, layout, tree, executor);
    if (frameIssue !== null) {
        return refused(frameIssue);
    }
    answers(layout, tree);
    const handles = preparePublications(exports, layout, tree);
    let support = replace(layout.requests.runtime, new Runtime());
    const structs = layout.structs.len();
    let types = emitTypes(program, layout, support);
    layout.requests.runtime = move(support);
    const missing = emitModule(program, choices, layout, tree);
    if (missing !== null) {
        return refused(missing);
    }
    const root = tree.root;
    executorInputs(selected, executor, root !== null && !root.executor.isEmpty(), exports);
    passedInputs(tree, exports);
    if (structs !== layout.structs.len()) {
        return refused(internal("late aggregate layout", null));
    }
    writtenStructs(layout, tree);
    const issue = applyAttributes(program, options, layout, tree, types);
    if (issue !== null) {
        return refused(issue);
    }
    let used = replace(layout.requests.runtime, new Runtime());
    used.bounded = options.nativeSources || selected.facts.driver.host !== null;
    includeSupport(used, selection, exports, layout.widths.contains(0), handles);
    storageSupport(used, layout);
    let project = new CSharpProject(runtimeFiles(used), move(links));
    if (handles) {
        addHandles(project, exports);
    }
    if (used.managed || used.numbers || used.scalarUnits || used.collections) {
        project.files.push(messages());
    }
    const modules = sourceFiles(
        tree,
        types,
        selected.facts.names,
        exports.len() === 0 ? "" : space,
        options.styleNames,
    );
    const applied = replace(tree.applied, new Map<uint32, Applied>());
    let symbols = new Symbols(tree, types, project.runtime.len() !== 0, move(modules), move(applied));
    symbols.callables = replace(tree.callables, new Callables());
    symbols.collect(tree, types);
    planImports(program, symbols, types, options.styleNames);
    symbols.sourceRoot = symbols.locations ? options.sourceRoot : "";
    if (layout.rawAddress) {
        const rows = prepareStorage(layout, tree, types);
        if (rows === null) {
            return refused(new Refusal("CSHARP_LINK", "No concrete C# Plain layout for this pointer element.", null));
        }
        storage(project, rows, tree, symbols.supportImports, used.pointerIdentity);
    }
    if (selection.main !== null) {
        project.files.push(startModule(symbols.applied(selection.main), selected.facts.failures.body(selection.main)));
    }
    ownFiles(project, selected, symbols, tree);
    writeParts(project, printModule(symbols, tree, types));
    writeTypes(project, layout, types, symbols, used.pointerIdentity);
    if (selection.main === null && !options.internalOnly) {
        const api = library(symbols, space, exports, new Notices(tree, types));
        publish(project, space, exports, api);
    }
    if (used.bounded) {
        project.runtime.push("sharing/Bounded.cs");
    }
    project.adapters = replace(tree.adapters, []);
    return new CSharpEmission(move(project), null);
}

function storageSupport(used: mut<Runtime>, layout: Layout): void {
    used.longLists = layout.lengths.len() !== 0;
    const variants: borrow<Variants> = layout.shapes.table.variants;
    used.variants = variants.unions.len() !== 0 || variants.singles || layout.shapes.table.parts.unions.len() !== 0;
    used.addresses = used.addresses || used.variants;
}

function includeSupport(
    used: mut<Runtime>,
    selection: CSharpSelection,
    exports: Publication[],
    collections: boolean,
    handles: boolean,
): void {
    if (selection.main !== null && selection.selected.facts.failures.body(selection.main)) {
        used.faults = true;
    }
    if (collections) {
        used.collections = true;
    }
    publicRuntime(exports, used);
    if (handles) {
        used.records = true;
        used.objects = true;
    }
}

function writeTypes(
    project: mut<CSharpProject>,
    layout: Layout,
    types: Struct[],
    symbols: Symbols,
    compare: boolean,
): void {
    const loans = unionLoans(types, symbols);
    if (!loans.isEmpty()) {
        project.files.push(new CSharpFile("generated/UnionLoans.cs", loans));
    }
    let layouts: string[] = [];
    const tags = symbols.tagDeclarations();
    if (!tags.isEmpty()) {
        layouts.push(tags);
    }
    const views = layout.shapes.table.addressed.origin;
    const words = pointerWords(layout.shapes.program);
    const support = printLayouts(layout.widths, layout.rawAddress, views, compare, words);
    if (!support.isEmpty()) {
        layouts.push(support);
    }
    const lengths = printLengths(layout.lengths, typeFunctions(layout.shapes));
    if (!lengths.isEmpty()) {
        layouts.push(lengths);
    }
    for (const item of types) {
        if (!symbols.modules.homes.containsKey(item.id)) {
            const members: borrow<string[] | null> = symbols.bodies.get(item.stem);
            layouts.push(printType(item, members, symbols));
        }
    }
    if (layouts.len() !== 0) {
        const header = programScope(project.runtime.len() !== 0) + symbols.supportImports;
        project.files.push(new CSharpFile("generated/Layouts.cs", header + layouts.join("\n")));
    }
}

function prepareStorage(layout: Layout, tree: mut<Tree>, types: Struct[]): PlainRow[] | null {
    for (let i: uint32 = 0; i < tree.adapters.len(); i += 1) {
        let row: mut<Adapter> = tree.adapters[i];
        if (row.access === "raw" && (row.operation === "View" || row.operation === "Edit")) {
            const count = layout.requests.retained.get(row.id);
            row.retainedRange = count !== null && count !== 0;
        }
    }
    return plainRows(layout, types);
}

function storage(project: mut<CSharpProject>, rows: PlainRow[], tree: Tree, imports: string, compare: boolean): void {
    if (rows.len() === 0) {
        return;
    }
    project.files.push(new CSharpFile("generated/RawLayouts.cs", plainSource(rows, imports)));
    const raw = rawSource(tree.adapters, rows, compare);
    if (!raw.isEmpty()) {
        project.files.push(new CSharpFile("generated/RawStorage.cs", raw));
    }
}

function bridges(project: mut<CSharpProject>, symbols: Symbols, tree: Tree): void {
    const stubs = nativeSymbols(symbols, tree.methods);
    if (!stubs.isEmpty()) {
        project.files.push(new CSharpFile("generated/NativeSymbols.cs", symbols.supportImports + stubs));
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
            if (seen.insert(type.qualified)) {
                project.types.push(type.copy());
            }
        }
        project.exports.push(new Exported(item, (space + "." + item.owner).split("@").join("")));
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
        }
        for (const input of publication.inputs) {
            const handle = input.handleId;
            if (handle !== null) {
                handles = true;
            }
            const id = input.callback;
            if (id !== null) {
                tree.hosts.set(id, input);
            }
        }
    }
    return handles;
}

// An exported function is called as its written body declares it.
function passedInputs(tree: Tree, exports: mut<Publication[]>): void {
    let rows = new Map<uint32, uint32>();
    for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
        rows.set(tree.methods[i].method, i);
    }
    for (let i: uint32 = 0; i < exports.len(); i += 1) {
        const id = exports[i].id;
        const applied: borrow<Applied | null> = tree.applied.get(id);
        const row = rows.get(applied === null ? id : applied.body);
        if (row === null) {
            throw new Error("An export without its written function");
        }
        const method: borrow<Routine> = tree.methods[row];
        for (let j: uint32 = 0; j < exports[i].inputs.len(); j += 1) {
            exports[i].inputs[j].passed = method.variables[method.inputs[j]].mode;
        }
    }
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

function writeParts(project: mut<CSharpProject>, parts: Part[]): void {
    for (const part of parts) {
        if (part.lines.len() !== 0 || part.members.len() !== 0) {
            project.files.push(new CSharpFile("generated/" + part.path + ".cs", part.text()));
        }
    }
}

// Shared supplies logical components. A package cannot inject a rooted
// path or a directory change into the native project.
function safePath(path: string): string {
    let parts: string[] = [];
    for (const part of path.split("/")) {
        let leaf = "";
        for (const character of part) {
            const code = character.code;
            const invalid =
                code < 32 ||
                code === 34 ||
                code === 42 ||
                code === 58 ||
                code === 60 ||
                code === 62 ||
                code === 63 ||
                code === 92 ||
                code === 124;
            leaf += invalid ? "_" : (fromCode(code) ?? "_");
        }
        if (leaf.isEmpty() || leaf === "." || leaf === "..") {
            leaf = "_";
        }
        parts.push(leaf);
    }
    return parts.join("/");
}

function declarationNames(files: mut<SourceFiles>, types: Struct[], naming: TypeNames, style: boolean): Set<string> {
    let occupied = new Set<string>();
    let owners = new Map<uint32, string>();
    let choices = new Map<uint32, string>();
    for (const item of types) {
        const home = files.homes.get(item.id);
        if (home === null) {
            continue;
        }
        const file = files.files[home];
        const base = file.slice(file.start(), file.findLast("/") ?? file.start()) + "/";
        owners.set(item.id, base);
        const key = item.stem;
        occupied.insert(base + identifierKey(item.stem));
        // A generic declaration has its own name, also where C# writes none of its parameters.
        if (item.parameters.len() !== 0 || item.home !== null) {
            continue;
        }
        const plain = className(title(naming.plainType(new Id<TypeRow>(item.id)), style));
        if (key !== plain && !reservedProduct(plain)) {
            choices.set(item.id, plain);
        }
    }
    for (const item of types) {
        const plain = choices.get(item.id);
        if (plain !== null && occupied.insert(owners[item.id] + identifierKey(plain))) {
            files.declared.set(item.stem, plain);
        }
    }
    return move(occupied);
}

function sourceFiles(tree: Tree, types: Struct[], naming: TypeNames, library: string, style: boolean): SourceFiles {
    let homes = new Map<uint32, uint32>();
    let modules = new Set<uint32>();
    let reserved = new Set<string>();
    reserved.insert("_");
    for (const name of "Start CompilerServices UnionTag ExportCalls ProcessCells RawLayouts RawStorage RawAddress NativeSymbols".split(
        " ",
    )) {
        reserved.insert(name);
    }
    for (const item of types) {
        const fallback = naming.home(new Id<TypeRow>(item.id));
        const home = item.home ?? (fallback === null ? null : fallback.position);
        if (home !== null) {
            homes.set(item.id, home);
            modules.insert(home);
        }
    }
    for (const id of tree.modules) {
        modules.insert(id);
    }
    let files = new Map<uint32, string>();
    let owners = new Map<uint32, string>();
    let paths = new Set<string>();
    let inner = title("inner", style);
    for (const id of modules) {
        const path = distinct(sourcePath(naming.path(new Id<ModuleKey>(id)), style), paths);
        files.set(id, path);
        if (path.startsWith("project/" + inner + "/")) {
            inner = title("implementation", style);
        }
    }
    let result = new SourceFiles(move(files), move(owners), move(homes));
    let occupied = new Set<string>();
    const products = declarationNames(result, types, naming, style);
    for (const file of result.files) {
        const parts = file.value.split("/");
        let space = "";
        let start: uint32 = 0;
        if (parts[0] === "project") {
            start = 1;
            if (!library.isEmpty()) {
                space = library + "." + inner;
            }
        }
        let base = start === 0 ? "" : "project";
        for (let i = start; i + 1 < parts.len(); i += 1) {
            const part = parts[i];
            const name = i === 0 && part.startsWith("@") ? identifierKey(part) : part;
            const child = className(products.contains(base + "/" + name) ? name + "Namespace" : name);
            base = base.isEmpty() ? part : base + "/" + part;
            occupied.insert(space + "." + className(name));
            occupied.insert(space + "." + child);
            space = space.isEmpty() ? child : space + "." + child;
        }
        result.spaces.set(file.key, space.isEmpty() ? "Tsonic.Generated" : space);
    }
    for (const item of types) {
        const home = result.homes.get(item.id);
        const space = home === null ? "Tsonic.Generated" : result.spaces[home];
        if (item.parameters.len() === 0) {
            result.products.set(item.stem, space);
        } else {
            result.families.set(item.stem, space);
        }
        occupied.insert(space + "." + (result.declared.get(item.stem) ?? item.stem));
    }
    let pending: uint32[] = [];
    for (const file of result.files) {
        const pieces = file.value.split("/");
        const stem = className(pieces[pieces.len() - 1]);
        const space = result.spaces[file.key];
        if (reserved.contains(identifierKey(stem)) || !occupied.insert(space + "." + stem)) {
            pending.push(file.key);
        } else {
            result.owners.set(file.key, stem);
        }
    }
    for (const id of pending) {
        const pieces = result.files[id].split("/");
        const space = result.spaces[id];
        const host = identifierKey(pieces[pieces.len() - 1]) + "Functions";
        let name = host;
        let index = pieces.len() - 1;
        while (!occupied.insert(space + "." + name)) {
            if (index === 0) {
                name += "Module";
            } else {
                index -= 1;
                name = title(identifierKey(pieces[index]), true) + name;
            }
        }
        result.owners.set(id, name);
    }
    memberNames(tree.members, result);
    return move(result);
}

function sourcePath(path: string, style: boolean): string {
    let segments: string[] = [];
    const parts = safePath(path).split("/");
    for (let i: uint32 = 0; i < parts.len(); i += 1) {
        const part = parts[i];
        if (i === 0 && part === "project") {
            segments.push(part);
        } else {
            const component = i === 0 ? identifierKey(part) : part;
            segments.push(identifierKey(className(title(component, style))));
        }
    }
    return segments.join("/");
}

function declareIn(scopes: mut<Map<string, Set<string>>>, space: string, name: string): void {
    if (!scopes.containsKey(space)) {
        scopes.set(space, new Set<string>());
    }
    scopes[space].insert(name);
}

function productIndices(types: Struct[]): Map<string, uint32 | null> {
    let indices = new Map<string, uint32 | null>();
    for (const item of types) {
        indices.set(item.stem, item.id);
    }
    return move(indices);
}

function planImports(program: Program, symbols: mut<Symbols>, types: Struct[], style: boolean): void {
    const indices = productIndices(types);
    let exports = new Map<string, Set<string>>();
    let scopes = new Map<string, Set<string>>();
    declareIn(scopes, "Tsonic", "Runtime");
    declareIn(scopes, "Tsonic", "Platform");
    declareIn(scopes, "Tsonic", "Native");
    declarationScopes(symbols, scopes, exports);
    for (const file of symbols.modules.files) {
        const id = file.key;
        const space = symbols.modules.spaces[id];
        for (const name of scopes[""]) {
            symbols.imports[id].visible.insert(identifierKey(name));
        }
        let parent = "";
        for (const word of space.split(".")) {
            parent = parent.isEmpty() ? word : parent + "." + word;
            for (const name of scopes[parent]) {
                symbols.imports[id].roots.insert(name);
                symbols.imports[id].visible.insert(identifierKey(name));
            }
        }
        let taken = new Set<string>();
        symbols.imports[id].usingNames.insert("Tsonic.Generated");
        for (const imported of symbols.imports[id].usingNames) {
            const owners: borrow<Set<string> | null> = exports.get(imported);
            if (owners !== null) {
                for (const name of owners) {
                    taken.insert(identifierKey(name));
                }
            }
        }
        for (const name of symbols.imports[id].visible) {
            taken.insert(name);
        }
        let productKeys: string[] = [];
        let ambiguousMembers: string[] = [];
        for (const binding of symbols.imports[id].bindings) {
            const key = identifierKey(binding.key);
            if (taken.contains(key)) {
                ambiguousMembers.push(binding.key);
            }
            taken.insert(key);
        }
        for (const key of ambiguousMembers) {
            symbols.imports[id].bind(key, "");
        }
        for (const item of symbols.imports[id].products) {
            const productName = identifierKey(symbols.modules.declared.get(item.key) ?? item.key);
            taken.insert(productName);
            productKeys.push(item.key);
        }
        for (const name of taken) {
            symbols.imports[id].visible.insert(name);
        }
        for (const key of productKeys) {
            const target = symbols.imports[id].products[key];
            const plain = symbols.modules.declared.get(key) ?? key;
            if (plain !== key) {
                symbols.imports[id].declared.set(key, plain);
            }
            if (target === space) {
                continue;
            }
            const product = indices[key];
            const authored =
                product === null ? null : program.importName(new Id<ModuleKey>(id), new Id<TypeRow>(product));
            let alias = plain;
            if (authored !== null && authored.renamed) {
                alias = className(title(authored.text, style));
            }
            if (alias === plain && !scopes[space].contains(plain)) {
                let ambiguous = false;
                for (const imported of symbols.imports[id].usingNames) {
                    if (imported !== target && scopes.containsKey(imported) && scopes[imported].contains(plain)) {
                        ambiguous = true;
                        break;
                    }
                }
                if (!ambiguous) {
                    continue;
                }
            }
            const pieces = target.split(".");
            let at = pieces.len();
            while (taken.contains(identifierKey(alias)) && at !== 0) {
                at -= 1;
                const word = identifierKey(pieces[at]);
                if (word !== identifierKey(alias)) {
                    alias = className(word + identifierKey(alias));
                }
            }
            if (alias === plain) {
                alias = identifierKey(alias) + "Type";
            }
            const local = distinct(alias, taken);
            symbols.imports[id].aliases.set(key, local);
            symbols.imports[id].visible.insert(identifierKey(local));
        }
        if (symbols.runtime && hidesSupport(symbols, id, taken)) {
            const alias = distinct("TsonicRuntime", taken);
            symbols.imports[id].runtimeAlias = alias;
            symbols.imports[id].visible.insert(alias);
        }
    }
}

function hidesSupport(symbols: Symbols, id: uint32, taken: Set<string>): boolean {
    for (const name of symbols.imports[id].referencedSupport) {
        if (taken.contains(name)) {
            return true;
        }
    }
    return false;
}

function declarationScopes(
    symbols: Symbols,
    scopes: mut<Map<string, Set<string>>>,
    exports: mut<Map<string, Set<string>>>,
): void {
    for (const product of symbols.modules.products) {
        const name = symbols.modules.declared.get(product.key) ?? product.key;
        declareIn(scopes, product.value, name);
        declareIn(exports, product.value, name);
    }
    for (const family of symbols.modules.families) {
        const name = symbols.modules.declared.get(family.key) ?? family.key;
        declareIn(scopes, family.value, name);
        declareIn(exports, family.value, name);
    }
    for (const file of symbols.modules.owners) {
        const space = symbols.modules.spaces[file.key];
        declareIn(scopes, space, file.value);
        declareIn(exports, space, file.value);
        let parent = "";
        for (const word of space.split(".")) {
            declareIn(scopes, parent, word);
            parent = parent.isEmpty() ? word : parent + "." + word;
        }
    }
}

// A member cannot have the name of its struct.
function memberNames(members: Member[], modules: mut<SourceFiles>): void {
    let names = new Map<string, Set<string>>();
    let conflicts = new Map<uint32, string>();
    let stems = new Map<string, string>();
    for (const row of members) {
        const owner = row.owner.split("<")[0];
        const stem = identifierKey(modules.declared.get(row.owner) ?? owner);
        if (!names.containsKey(owner)) {
            names.set(owner, new Set<string>());
        }
        if (identifierKey(row.authored) === stem) {
            stems.set(owner, stem);
            conflicts.set(row.method, owner);
        } else {
            names[owner].insert(identifierKey(row.authored));
        }
    }
    let replacements = new Map<string, string>();
    for (const conflict of conflicts) {
        const owner = conflict.value;
        if (!replacements.containsKey(owner)) {
            replacements.set(owner, distinct(stems[owner] + "Func", names[owner]));
        }
        modules.renamed.set(conflict.key, replacements[owner]);
    }
}

function typeFunctions(shapes: Shapes): uint32[] {
    const types: borrow<Types> = shapes.program.types;
    let result: uint32[] = [];
    for (let i: uint32 = 0; shapes.table.generics.heads.functions && i < types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (is<ConstructorType>(types.at(type).shape) && !types.open(type)) {
            result.push(i);
        }
    }
    return move(result);
}
