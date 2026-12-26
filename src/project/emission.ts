import type { Tree } from "../tree/tree.js";
import type { Adapter } from "../tree/binding.js";
import { internal } from "../selection/diagnostic.js";
import { Id } from "@base/identity/id";
import type { ModuleKey } from "@source/project";
import type { PublicType, Publication } from "../tree/publication.js";
import { library } from "../printer/publication.js";
import { encoded } from "../selection/public-names.js";
import type { Reach } from "@program/targets/reach";
import { applyAttributes } from "../selection/attributes.js";
import { runtimeFiles } from "../runtime/files.js";
import { Runtime } from "../runtime/catalog.js";
import { textData } from "../printer/words.js";
import { messages } from "./messages.js";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import { Shapes } from "../layout/size.js";
import { Layout } from "../layout/layout.js";
import { printTypes } from "../printer/struct.js";
import { emitTypes } from "../emit/types/struct.js";
import { selectLinks } from "../selection/links.js";
import type { Selection } from "../selection/modules.js";
import { emitModule, reserveModule } from "../emit/module.js";
import { printModule } from "../printer/module.js";
import type { CSharpOptions } from "../selection/options.js";
import { CSharpFile } from "./files.js";
import { startModule } from "./start.js";

export class Exported implements ImplicitlyCopyable {
    readonly module: string;
    readonly name: string;
    readonly method: string;
    readonly owner: string;
    readonly waits: boolean;
    readonly fails: boolean;
    constructor(item: Publication, owner: string) {
        this.module = item.module;
        this.name = item.method;
        this.method = item.native;
        this.owner = owner;
        this.waits = item.waits;
        this.fails = item.fails;
    }
}

export class CSharpProject {
    adapters: Adapter[];
    host: string | null;
    types: PublicType[];
    exports: Exported[];
    files: CSharpFile[];
    runtime: string[];
    constructor(runtime: owned<string[]>) { this.types = []; this.host = null; this.adapters = []; this.exports = []; this.files = []; this.runtime = move(runtime); }
}

export class CSharpEmission {
    readonly project: CSharpProject | null;
    readonly diagnostic: Refusal | null;

    constructor(project: owned<CSharpProject | null>, diagnostic: Refusal | null) {
        this.project = move(project);
        this.diagnostic = diagnostic;
    }
}

function refused(diagnostic: Refusal): CSharpEmission { return new CSharpEmission(null, diagnostic); }

export function emitProject(program: Program, options: CSharpOptions, selection: Selection): CSharpEmission {
    const reach: borrow<Reach> = selection.reach;
    const shapes = new Shapes(program, selection.table);
    let layout = new Layout(shapes, options.test, options.sourceRoot);
    const adapters = selectLinks(program, reach, layout, options.names);
    if (is<Refusal>(adapters)) return refused(adapters);
    let tree = reserveModule(program, reach, layout);
    if (is<Refusal>(tree)) return refused(tree);
    tree.adapters = move(adapters);
    const handles = preparePublications(selection, layout, tree);
    let types = emitTypes(program, layout);
    const missing = emitModule(program, reach, layout, tree);
    if (missing !== null) return refused(missing);
    if (types.count !== layout.structs.count) return refused(internal("late aggregate layout", null));
    const issue = applyAttributes(program, options, layout, tree, types);
    if (issue !== null) return refused(issue);
    let used = new Runtime();
    used.include(tree, types);
    for (let i: uint32 = 0; i < reach.externals.count(); i += 1) {
        if (!program.rows.externals.at(reach.externals.at(i)).rules.effects.independent) used.tasks = true;
    }
    if (layout.widths.has(0)) used.collections = true;
    publicRuntime(selection, used);
    if (selection.main === null && used.text) used.boundary = true;
    if (handles) { used.records = true; used.objects = true; }
    let project = new CSharpProject(runtimeFiles(used));
    if (handles) addHandles(project, selection);
    if (used.reader) {
        if (options.reader.count === 0) return refused(new Refusal("CSHARP_PROJECT", "Missing dynamic pattern reader. Reinstall the C# command or set TSONIC_CSHARP_RUNTIME to a prepared runtime containing reader/files.txt.", null));
        let known = new Set<string>();
        for (const file of project.runtime) known.add(file);
        for (const file of options.reader) if (known.add(file)) project.runtime.add(file);
    }
    if (used.literals.count !== 0 || used.patterns.count !== 0) project.files.add(new CSharpFile("generated/Data0.cs", textData(used.literals, used.patterns)));
    if (used.managed || used.numbers || used.mutex || used.tables || used.text || used.collections) project.files.add(messages());
    const main = selection.main;
    if (main !== null) project.files.add(startModule(main, used.tasks, selection.waits));
    const parts = printModule(tree);
    for (const part of parts) {
        if (part.lines.count === 0) continue;
        const source = part.source;
        let name = "M0";
        if (source !== null && parts.count > 1) {
            const row = program.rows.modules.at(new Id<ModuleKey>(source));
            const hash: borrow<((text: string) => string) | null> = options.digest;
            name = hash === null ? `Module${source}` : "M_" + hash(row.packageInstance + "\u0000" + row.name);
        }
        if (part.index !== 0) name += `_${part.index}`;
        project.files.add(new CSharpFile("generated/" + name + ".cs", resolveOwners(part.text(), layout.nativeModules)));
    }
    if (layout.structs.count !== 0 || layout.widths.count !== 0) project.files.add(new CSharpFile("generated/Types0.cs", resolveOwners(printTypes(types, layout.widths), layout.nativeModules)));
    if (main === null && !options.internalOnly) {
        const problem = publish(project, options, selection, used.tasks);
        if (problem !== null) return refused(problem);
    }
    // Let the command inspect exactly the transports used by the printer.
    project.adapters = replace(tree.adapters, []);
    return new CSharpEmission(move(project), null);
}

function publish(project: mut<CSharpProject>, options: CSharpOptions, selection: Selection, hosted: boolean): Refusal | null {
    let key = "Package" + encoded(options.identity);
    if (options.identity.isEmpty) {
        const hash: borrow<((text: string) => string) | null> = options.digest;
        if (hash === null) return new Refusal("CSHARP_EXPORT", "Supply the library identity or a content digest.", null);
        let parts: string[] = [];
        for (const row of selection.publications) parts.add(`${row.owner}:${row.method}`);
        for (const file of project.files) parts.add(`${file.path}:${file.text}`);
        key = "Content" + encoded(hash(parts.join("\n")));
    }
    const space = "Tsonic.Exports." + key;
    if (hosted) {
        project.host = space + ".Host";
        project.runtime.add("async/Host.cs");
        project.runtime.add("async/Publication.cs");
    }
    let seen = new Set<string>();
    for (const item of selection.publications) {
        for (const type of item.types) if (seen.add(type.name)) project.types.add(type.copy());
        project.exports.add(new Exported(item, space + "." + item.owner));
    }
    project.files.add(new CSharpFile("generated/Exports.cs", library(space, selection.publications, hosted)));
    return null;
}

// Generic supplier types nest inside other type spellings before linking.
// Quoted source text escapes control characters, so only type references
// contain this delimiter. Resolve each reference from the same owner table
// as ordinary calls, without interpreting a package instance identifier.
export function resolveOwners(text: string, owners: Map<uint32, string>): string {
    if (!text.contains("\u0001")) return text;
    let names = new Map<string, string>();
    for (const pair of owners) names.set(`${pair.key}`, pair.value);
    let parts = text.split("\u0001");
    for (let i: uint32 = 1; i < parts.count; i += 2) {
        const name = names.get(parts[i]);
        if (name === null) throw new Error("Missing native module " + parts[i]);
        parts[i] = name;
    }
    return parts.join("");
}

function publicRuntime(selection: Selection, used: mut<Runtime>): void {
    for (const row of selection.publications) {
        used.published(row.result);
        for (const shape of row.shapes) for (const field of shape.fields) used.published(field);
        for (const input of row.inputs) used.published(input);
    }
}

function preparePublications(selection: Selection, layout: mut<Layout>, tree: mut<Tree>): boolean {
    let handles = false;
    for (const publication of selection.publications) {
        const output = publication.result.handleId;
        if (output !== null) { handles = true; layout.policies.add(output); }
        for (const input of publication.inputs) {
            const handle = input.handleId;
            if (handle !== null) { handles = true; layout.policies.add(handle); }
            const id = input.callback;
            if (id !== null) tree.hosts.set(id, input);
        }
    }
    return handles;
}

function addHandles(project: mut<CSharpProject>, selection: Selection): void {
    project.runtime.add("storage/Handles.cs");
    for (const row of selection.publications) {
        for (const type of row.types) if (type.category === "reference") {
            project.runtime.add("storage/ReferenceHandles.cs");
            return;
        }
    }
}
