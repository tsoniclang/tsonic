import { Id } from "@base/identity/id";
import type { TypeRow } from "@types/rows/type-rows";
import type { ModuleKey } from "@source/project";
import type { TypeNames } from "@program/types/public-names";
import { reservedProduct } from "../layout/products.js";
import { className, title } from "../layout/platform.js";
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
import { type Struct, distinct, identifierKey } from "../tree/item.js";
import { foreignCalls } from "../printer/foreign.js";
import { nativeSymbols } from "../printer/symbol.js";
import { Notices } from "../printer/attribute.js";
import { specialize } from "./definitions.js";
import type { Routine } from "../tree/routine.js";
import { CheckedElement, Invoke, Reference, Syntax, type Expression } from "../tree/expression.js";
import { Assign, Declare, Return, LocalFunction, type Statement } from "../tree/statement.js";
import { type Tree, SourceFiles } from "../tree/tree.js";
import type { Adapter, PlainRow } from "../tree/binding.js";
import { internal } from "../selection/diagnostic.js";
import type { PublicType, Publication } from "../tree/publication.js";
import { library } from "../printer/publication.js";
import { packageSpace } from "../selection/public/names.js";
import type { Selection } from "@program/targets/control/select";
import { applyAttributes } from "../selection/attributes.js";
import { runtimeFiles } from "../runtime/files.js";
import { Runtime } from "../tree/catalog.js";
import { messages } from "./messages.js";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import { Shapes } from "../layout/size.js";
import { Layout } from "../layout/layout.js";
import { printType, printLayouts, unionLoans } from "../printer/struct.js";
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
    const table = prepareShapes(
        program,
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
    includeSupport(used, selection, exports, layout.widths.contains(0), handles);
    let project = new CSharpProject(runtimeFiles(used), move(links));
    if (handles) {
        addHandles(project, exports);
    }
    if (used.managed || used.numbers || used.text || used.collections) {
        project.files.push(messages());
    }
    scopeReturns(tree);
    const modules = sourceFiles(
        tree,
        types,
        selected.facts.names,
        exports.len() === 0 ? "" : space,
        options.styleNames,
    );
    specialize(program, selected, table, tree);
    let symbols = new Symbols(tree, types, project.runtime.len() !== 0, move(modules));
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
        project.files.push(
            startModule(symbols.qualified(selection.main), selected.facts.failures.body(selection.main)),
        );
    }
    const report = reportSource(selected.facts.driver.host !== null, selected.facts.driver.claim !== null);
    if (!report.isEmpty()) {
        project.files.push(new CSharpFile("generated/Report.cs", report));
    }
    bridges(project, symbols, tree);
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

function includeSupport(
    used: mut<Runtime>,
    selection: CSharpSelection,
    exports: Publication[],
    collections: boolean,
    handles: boolean,
): void {
    if (used.boundary) {
        used.text = true;
    }
    if (selection.main !== null && selection.selected.facts.failures.body(selection.main)) {
        used.faults = true;
    }
    if (collections) {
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
    const support = printLayouts(layout.widths, layout.rawAddress, layout.shapes.table.addressed.origin, compare);
    if (!support.isEmpty()) {
        layouts.push(support);
    }
    for (const item of types) {
        if (!item.duplicate && !symbols.modules.homes.containsKey(item.id)) {
            const members: borrow<string[] | null> = symbols.bodies.get(item.type.keyword);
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
        project.files.push(new CSharpFile("generated/RawStorage.cs", imports + raw));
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

function methodHomes(tree: mut<Tree>, declarations: Map<string, uint32>, modules: mut<Set<uint32>>): void {
    let local = new Map<uint32, uint32>();
    let moved: uint32[] = [];
    for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
        if (tree.methods[i].lexical) {
            local.set(tree.methods[i].method, i);
            continue;
        }
        const receiver = tree.methods[i].receiver;
        if (receiver !== null && !tree.methods[i].explicitReceiver) {
            const home = declarations.get(tree.methods[i].variables[receiver].type.keyword);
            if (home !== null && home !== tree.methods[i].sourceModule) {
                tree.methods[i].sourceModule = home;
                moved.push(i);
            }
        }
        modules.insert(tree.methods[i].sourceModule);
    }
    for (let at: uint32 = 0; at < moved.len(); at += 1) {
        const owner = moved[at];
        const home = tree.methods[owner].sourceModule;
        for (let j: uint32 = 0; j < tree.methods[owner].statements.len(); j += 1) {
            const item: borrow<Statement> = tree.methods[owner].statements[j];
            if (is<LocalFunction>(item)) {
                const index = local[item.method];
                tree.methods[index].sourceModule = home;
                moved.push(index);
            }
        }
    }
}

function declarationNames(files: mut<SourceFiles>, types: Struct[], naming: TypeNames, style: boolean): Set<string> {
    let occupied = new Set<string>();
    let owners = new Map<uint32, string>();
    let choices = new Map<uint32, string>();
    for (const item of types) {
        const home = files.homes.get(item.id);
        if (home === null || item.duplicate) {
            continue;
        }
        const file = files.files[home];
        const base = file.slice(file.start(), file.findLast("/") ?? file.start()) + "/";
        owners.set(item.id, base);
        const key = item.type.keyword;
        const stem = item.definition.split("<")[0];
        occupied.insert(base + identifierKey(stem));
        if (key !== item.definition) {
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
            files.declared.set(item.type.keyword, plain);
        }
    }
    return move(occupied);
}

function sourceFiles(
    tree: mut<Tree>,
    types: Struct[],
    naming: TypeNames,
    library: string,
    style: boolean,
): SourceFiles {
    let homes = new Map<uint32, uint32>();
    let declarations = new Map<string, uint32>();
    let modules = new Set<uint32>();
    let reserved = new Set<string>();
    reserved.insert("_");
    for (const name of "Start CompilerServices UnionTag ExportCalls ProcessCells RawLayouts RawStorage RawAddress NativeSymbols".split(
        " ",
    )) {
        reserved.insert(name);
    }
    for (const item of types) {
        const storage = item.storageHome;
        if (storage !== null) {
            modules.insert(storage);
        }
        const fallback = naming.home(new Id<TypeRow>(item.id));
        const home = item.familyHome ?? (fallback === null ? null : fallback.position);
        if (home !== null) {
            homes.set(item.id, home);
            declarations.set(item.type.keyword, home);
            modules.insert(home);
        }
    }
    methodHomes(tree, declarations, modules);
    let files = new Map<uint32, string>();
    for (const item of tree.constants) {
        const module = item.module;
        if (module !== null) {
            modules.insert(module);
        }
    }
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
        const storage = item.storageHome;
        if (storage !== null) {
            result.products.set(item.storageName, result.spaces[storage]);
            occupied.insert(result.spaces[storage] + "." + item.storageName);
        }
        result.products.set(item.type.keyword, space);
        const stem = item.definition.split("<")[0];
        if (item.definition.contains("<")) {
            result.families.set(stem, space);
        }
        occupied.insert(space + "." + (result.declared.get(item.type.keyword) ?? stem));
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
    memberNames(tree, result);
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
        indices.set(item.type.keyword, item.id);
        if (item.storageHome !== null) {
            indices.set(item.storageName, null);
        }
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
        const importedText =
            symbols.runtime &&
            taken.contains("Text") &&
            symbols.imports[id].referencedSupport.contains("Text") &&
            !symbols.imports[id].visible.contains("Text") &&
            !symbols.imports[id].bindings.containsKey("Text");
        let needsTextName = false;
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
            needsTextName = needsTextName || productName === "Text";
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
        if (importedText && !needsTextName) {
            symbols.imports[id].textAlias = true;
            symbols.imports[id].visible.remove("Text");
            taken.remove("Text");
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

// Only a byref local with one initializer and no rebinding has
// the lifetime of its initializer on every return edge.
function refInitializer(row: Routine, slot: uint32): uint32 | null {
    const variable = row.variables[slot];
    if (variable.mode.isEmpty() || variable.captured || !variable.backing.isEmpty()) {
        return null;
    }
    let result: uint32 | null = null;
    for (const statement of row.statements) {
        if (is<Declare>(statement) && statement.variable === slot) {
            if (result !== null || statement.initial === null || statement.materialized) {
                return null;
            }
            result = statement.initial;
        } else if (is<Assign>(statement) && statement.operator === "= ref") {
            const target: borrow<Expression> = row.expressions[statement.target];
            if (is<Reference>(target) && !target.constant && target.slot === slot) {
                return null;
            }
        }
    }
    return result;
}

function arrayReference(row: Routine, id: uint32, proven: Set<uint32>): boolean {
    const item: borrow<Expression> = row.expressions[id];
    if (is<Reference>(item) && !item.constant && item.fields.len() === 0) {
        const initial = refInitializer(row, item.slot);
        return initial !== null && initial < id && arrayReference(row, initial, proven);
    }
    if (is<Invoke>(item)) {
        return item.direct && !item.native && item.slot === null && proven.contains(item.method);
    }
    let receiver: uint32 = 0;
    if (is<CheckedElement>(item)) {
        receiver = item.receiver;
    } else if (is<Syntax>(item) && item.projection && item.children.len() === 2) {
        receiver = item.children[0];
    } else {
        return false;
    }
    const type = row.expressionTypes[receiver];
    return type.listForm === "array" || (type.block && type.inlineStorage.isEmpty() && !type.emptyArray);
}

function arrayReturns(row: Routine, proven: Set<uint32>): boolean {
    let found = false;
    for (const item of row.statements) {
        if (is<Return>(item)) {
            const value = item.value;
            if (!item.byRef || value === null || !arrayReference(row, value, proven)) {
                return false;
            }
            found = true;
        }
    }
    return found;
}

// No returned byref may refer to an input slot. A direct call can
// forward that guarantee only after the callee has established it.
function scopeReturns(tree: mut<Tree>): void {
    let candidates: uint32[] = [];
    for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
        if (!tree.methods[i].result.refReturn.isEmpty()) {
            candidates.push(i);
        }
    }
    let proven = new Set<uint32>();
    let changed = true;
    while (changed) {
        changed = false;
        for (const i of candidates) {
            const row: borrow<Routine> = tree.methods[i];
            if (!proven.contains(row.method) && arrayReturns(row, proven)) {
                proven.insert(row.method);
                changed = true;
            }
        }
    }
    for (const i of candidates) {
        if (proven.contains(tree.methods[i].method)) {
            for (let j: uint32 = 0; j < tree.methods[i].inputs.len(); j += 1) {
                const slot = tree.methods[i].inputs[j];
                if (!tree.methods[i].variables[slot].mode.isEmpty()) {
                    tree.methods[i].variables[slot].scoped = true;
                }
            }
        } else if (tree.methods[i].returnsReceiver) {
            tree.methods[i].explicitReceiver = true;
        }
    }
}

function memberNames(tree: mut<Tree>, modules: SourceFiles): void {
    let names = new Map<string, Set<string>>();
    let owners = new Map<uint32, string>();
    let stems = new Map<string, string>();
    for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
        const row: borrow<Routine> = tree.methods[i];
        const receiver = row.receiver;
        if (receiver === null || row.explicitReceiver || row.constructs || row.authored.isEmpty()) {
            continue;
        }
        const key = row.variables[receiver].type.keyword;
        const owner = key.split("<")[0];
        const stem = identifierKey(modules.declared.get(key) ?? owner);
        if (!names.containsKey(owner)) {
            names.set(owner, new Set<string>());
        }
        if (identifierKey(row.authored) === stem) {
            stems.set(owner, stem);
            owners.set(i, owner);
        } else {
            names[owner].insert(identifierKey(row.authored));
        }
    }
    let replacements = new Map<string, string>();
    for (const conflict of owners) {
        const owner = conflict.value;
        if (!replacements.containsKey(owner)) {
            replacements.set(owner, distinct(stems[owner] + "Func", names[owner]));
        }
        tree.methods[conflict.key].authored = replacements[owner];
    }
}
