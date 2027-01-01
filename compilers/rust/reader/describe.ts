import { resolve } from "node:path";
import { Tools } from "./cargo";
import { attribute, markers, Marker } from "./markers";
import { Json } from "./json";
import { Documents, Loaded } from "./loaded";
import { spelling } from "./signatures";
import { begin } from "./tool";
import { Document } from "./document";
import { Home, Homes } from "./homes";
import { Crate, Library, Link, Reference, Item, Forward } from "./links";
import { describeItem, wrappers } from "./shapes";

function failed(module: string, issue: owned<string>): Library {
    let lib = new Library(module);
    lib.code = "RUST_LINK";
    lib.error = issue;
    return move(lib);
}

function selected(folder: string, module: string, requested: string[], reader: mut<Reader>, producer: string): Library {
    const root = module.split("::")[0];
    const reason = reader.tools.missing(folder, true);
    if (reason !== null) {
        let refused = new Library(module);
        refused.code = "RUST_VERSION";
        refused.error = reason;
        return move(refused);
    }
    reader.folder = folder;
    const issue = reader.load(folder, root, producer);
    if (!issue.isEmpty()) {
        return failed(module, issue);
    }
    let loaded = reader.take(folder, root, producer);
    loaded.homes.nativeFile = false;
    let result: Library[] = [loaded.library(module)];
    inspect(loaded, requested, reader, result);
    reader.keep(folder, root, producer, move(loaded));
    return result.remove(0);
}

export function applicationModules(folder: owned<string>, modules: string[], reader: mut<Reader>): Library[] {
    reader.folder = folder;
    const found = reader.supplied.document(folder, "", folder, modules);
    let result: Library[] = [];
    if (is<string>(found)) {
        for (let i: uint32 = 0; i < modules.len(); i += 2) {
            result.push(failed("crate::" + modules[i], found));
        }
        return move(result);
    }
    let loaded = new Loaded(move(found), "crate");
    reader.enter(loaded);
    loaded.homes.nativeFile = true;
    for (let i: uint32 = 0; i < modules.len(); i += 2) {
        result.push(loaded.library("crate::" + modules[i]));
    }
    const all: string[] = [];
    inspect(loaded, all, reader, result);
    return move(result);
}

// Only public module declarations in the crate can supply an installed file.
/** Inspect the selected library target, including crate for the source library at the project root. */
export function installedSource(folder: owned<string>, alias: string, file: string, reader: mut<Reader>): Library {
    reader.folder = folder;
    const issue = reader.load(folder, alias, folder);
    if (!issue.isEmpty()) {
        return failed(alias, issue);
    }
    let loaded = reader.take(folder, alias, folder);
    loaded.homes.nativeFile = true;
    const path = sourceModule(loaded.doc, loaded.homes, alias, loaded.base, file);
    let result: Library[] = [loaded.library(path ?? alias)];
    if (path === null) {
        result[0].code = "RUST_LINK";
        result[0].error = "Expected one public Rust module for " + file;
    } else {
        const all: string[] = [];
        inspect(loaded, all, reader, result);
    }
    reader.keep(folder, alias, folder, move(loaded));
    return result.remove(0);
}

function atSource(doc: Document, item: uint32, folder: string, file: string): boolean {
    const span = doc.json.get(item, "span");
    const name = doc.json.field(span, "filename");
    return !name.isEmpty() && resolve(folder, name) === file;
}

function sourceModule(doc: Document, homes: Homes, alias: string, folder: string, file: string): string | null {
    let path: string | null = atSource(doc, doc.root, folder, file) ? alias : null;
    for (const home of homes.entries) {
        if (home.item === 0 || doc.json.key(doc.inner(home.item)) !== "module") {
            continue;
        }
        if (!atSource(doc, home.item, folder, file)) {
            continue;
        }
        if (path !== null && path !== home.path) {
            return null;
        }
        path = home.path;
    }
    return path;
}

// A private item can export an unmangled linker symbol. Restrict the scan
// to this crate, independently of the public paths exposed by Homes.
function collectSymbols(j: Json, symbols: mut<Set<string>>): void {
    const index = j.get(j.root, "index");
    for (let item = j.first(index); item !== 0; item = j.next(index, item)) {
        if (j.field(item, "crate_id") !== "0") {
            continue;
        }
        const attrs = j.get(item, "attrs");
        for (let attr = j.first(attrs); attr !== 0; attr = j.next(attrs, attr)) {
            const name = j.text(attr) === "no_mangle" ? j.field(item, "name") : j.field(attr, "export_name");
            if (!name.isEmpty()) {
                symbols.insert(name);
            }
        }
    }
}

// All modules of one crate use the same document and the same public paths.
function inspect(loaded: mut<Loaded>, requested: string[], reader: mut<Reader>, result: mut<Library[]>): void {
    const root = result[0].module.split("::")[0];
    for (let i: uint32 = 0; i < result.len(); i += 1) {
        result[i].nativeFile = loaded.homes.nativeFile;
    }
    if (standard(root)) {
        reader.standardHomes(loaded.doc, loaded.homes);
    } else {
        reader.imports(loaded.doc, loaded.homes, result);
    }
    loaded.homes.partial = reader.partial;
    for (const name of reader.members) {
        loaded.homes.members.insert(name);
    }
    for (const crate of ["core", "std"]) {
        if (root === crate || root === "core" || reader.folder.isEmpty() || !loaded.doc.usesAliases(crate)) {
            continue;
        }
        const issue = reader.index(reader.folder, crate);
        if (!issue.isEmpty()) {
            for (let i: uint32 = 0; i < result.len(); i += 1) {
                result[i].code = "RUST_LINK";
                result[i].error = issue;
            }
            return;
        }
    }
    if (standard(root)) {
        reader.indexAliases(loaded, root);
    }
    for (const entry of reader.aliases) {
        loaded.homes.aliases.set(entry.key, entry.value);
    }
    for (let i: uint32 = 0; i < result.len(); i += 1) {
        inModule(result[i], loaded.doc, loaded.homes, requested);
        if (result[i].error.isEmpty()) {
            wrappers(result[i], reader.wrapperHomes);
        }
    }
}

function inModule(lib: mut<Library>, doc: Document, homes: Homes, requested: string[]): void {
    const module: borrow<string> = lib.module;
    if (doc.version !== "60") {
        lib.code = "RUST_VERSION";
        lib.error = "Expected rustdoc JSON format 60, found " + doc.version;
        return;
    }
    if (doc.root === 0 || !homes.modules.contains(module)) {
        lib.code = "RUST_LINK";
        const path = module.split("::");
        let prefix = path[0];
        for (let i: uint32 = 1; i < path.len(); i += 1) {
            prefix += "::" + path[i];
            const destination = homes.redirects.get(prefix);
            if (destination !== null) {
                lib.redirect = module.replaceAll(prefix, destination);
                break;
            }
        }
        lib.error = "No public Rust module " + module;
        return;
    }
    markers(lib, requested);
    collect(lib, doc, homes, requested);
}

export function standard(root: string): boolean {
    return root === "std" || root === "core" || root === "alloc";
}

export class Reader {
    tools: Tools;
    folder: string;
    aliases: Map<string, string>;
    members: Set<string>;
    partial: boolean;
    files: Set<string>;
    sources: string[];
    symbols: Set<string>;
    crates: Crate[];
    private described: Set<string>;
    /** Where the documents of the crates come from. */
    supplied: Documents;
    // Each crate that this command has inspected.
    private documents: Map<string, Loaded>;

    remember(this: mut<Reader>, lib: Library): void {
        const row = lib.crate;
        if (row !== null && this.described.insert(lib.instance)) {
            this.crates.push(row);
        }
    }

    private missingEdges: Map<uint32, string>;
    private ids: Map<string, uint32>;
    private links: Link[];
    wrapperHomes: Map<string, string>;
    private inspected: Set<string>;
    private definitions: Map<string, string>;
    private standardIds: Map<string, string>;
    private exposed: Map<string, string>;

    constructor(supplied: owned<Documents>) {
        begin();
        this.supplied = move(supplied);
        this.tools = new Tools();
        this.folder = "";
        this.aliases = new Map<string, string>();
        this.members = new Set<string>();
        this.partial = false;
        this.files = new Set<string>();
        this.sources = [];
        this.symbols = new Set<string>();
        this.crates = [];
        this.described = new Set<string>();
        this.documents = new Map<string, Loaded>();
        this.ids = new Map<string, uint32>();
        this.missingEdges = new Map<uint32, string>();
        this.links = [];
        this.wrapperHomes = new Map<string, string>();
        this.inspected = new Set<string>();
        this.definitions = new Map<string, string>();
        this.standardIds = new Map<string, string>();
        this.exposed = new Map<string, string>();
    }

    private key(folder: string, root: string, producer: string): string {
        return standard(root)
            ? root + "\u0000" + this.tools.compiler(folder)
            : root + "\u0000" + folder + "\u0000" + producer;
    }

    /** Inspects the crate unless this command already did. Empty if its document is there, else the reason. */
    load(this: mut<Reader>, folder: string, root: string, producer: string): string {
        const key = this.key(folder, root, producer);
        if (this.documents.containsKey(key)) {
            return "";
        }
        const none: string[] = [];
        const found = this.supplied.document(folder, root, producer, none);
        if (is<string>(found)) {
            return found;
        }
        let loaded = new Loaded(move(found), root);
        this.enter(loaded);
        this.documents.set(key, move(loaded));
        return "";
    }

    /** Registers the input files and the linker symbols of an inspected crate. */
    enter(this: mut<Reader>, loaded: Loaded): void {
        for (const file of loaded.files) {
            this.files.insert(file);
        }
        if (loaded.doc.version === "60") {
            collectSymbols(loaded.doc.json, this.symbols);
        }
    }

    /** Takes a loaded document out while the reader works with it. `keep` puts it back. */
    take(this: mut<Reader>, folder: string, root: string, producer: string): Loaded {
        let found = this.documents.remove(this.key(folder, root, producer));
        if (found === null) {
            throw new Error("The document of " + root + " is not loaded");
        }
        return move(found);
    }

    keep(this: mut<Reader>, folder: string, root: string, producer: string, loaded: owned<Loaded>): void {
        this.documents.set(this.key(folder, root, producer), move(loaded));
    }

    standardHomes(this: mut<Reader>, doc: Document, homes: Homes): void {
        homes.definitions(doc, this.definitions);
    }

    // A private use in a native file creates no public re-export. Only
    // an identity already selected through its defining crate can name it.
    imports(doc: Document, homes: mut<Homes>, libraries: mut<Library[]>): void {
        if (this.standardIds.len() === 0) {
            return;
        }
        const j: borrow<Json> = doc.json;
        for (const row of j.children(j.get(j.root, "paths"))) {
            const kind = j.field(row, "kind");
            if (kind !== "struct" && kind !== "enum") {
                continue;
            }
            const id = j.key(row);
            if (j.field(row, "crate_id") === "0" || (homes.imported.containsKey(id) && !homes.taken.contains(id))) {
                continue;
            }
            const path = this.definitions.get(doc.canonical(id));
            if (path === null || path.isEmpty()) {
                continue;
            }
            const identity = this.standardIds.get(path);
            if (identity === null || identity.isEmpty()) {
                continue;
            }
            homes.imported.set(id, path);
            homes.taken.insert(id);
            for (let i: uint32 = 0; i < libraries.len(); i += 1) {
                libraries[i].standards.set(path, identity);
            }
        }
    }

    index(this: mut<Reader>, folder: string, root: string): string {
        if (this.inspected.contains(root)) {
            return "";
        }
        const issue = this.load(folder, root, folder);
        if (!issue.isEmpty()) {
            return issue;
        }
        let loaded = this.take(folder, root, folder);
        const answer = this.indexLoaded(folder, root, loaded);
        this.keep(folder, root, folder, move(loaded));
        return answer;
    }

    private indexLoaded(this: mut<Reader>, folder: string, root: string, loaded: mut<Loaded>): string {
        if (loaded.doc.version !== "60") {
            return "Invalid rustdoc version for " + root;
        }
        loaded.homes.definitions(loaded.doc, this.definitions);
        if (root !== "core" && loaded.doc.usesAliases("core")) {
            const issue = this.index(folder, "core");
            if (!issue.isEmpty()) {
                return issue;
            }
        }
        this.indexAliases(loaded, root);
        return "";
    }

    /** Enters the aliases of a crate once. */
    indexAliases(this: mut<Reader>, loaded: mut<Loaded>, root: string): void {
        if (!loaded.indexed) {
            loaded.doc.scalarAliases(this.aliases);
            loaded.indexed = true;
        }
        this.inspected.insert(root);
    }

    private forwards(this: mut<Reader>, folder: string, lib: mut<Library>): void {
        for (let i: uint32 = 0; i < lib.forwards.len(); i += 1) {
            const module: borrow<string> = lib.forwards[i].module;
            const issue = this.index(folder, module.split("::")[0]);
            const path = module + "::" + lib.forwards[i].target;
            const resolved = this.definitions.get(path);
            if (!issue.isEmpty() || resolved === null || resolved.isEmpty()) {
                lib.code = "RUST_LINK";
                lib.error = issue.isEmpty() ? "No unique public Rust home for " + path : issue;
                return;
            }
            const visible: borrow<string> = lib.forwards[i].exposed;
            if (!this.exposed.containsKey(resolved)) {
                this.exposed.set(resolved, visible);
            }
            let next = new Forward(lib.forwards[i].name, resolved, lib.forwards[i].exported, visible);
            next.local = lib.forwards[i].local;
            lib.forwards[i] = move(next);
        }
    }

    private linked(item: Item): Link {
        let link = item.link.copy();
        const parts = item.path.split("::");
        link.home = parts[parts.len() - 1];
        let path = parts[0];
        for (let i: uint32 = 1; i < parts.len(); i += 1) {
            path += "::" + parts[i];
            const exposed = this.exposed.get(path);
            if (exposed !== null && (link.path === path || link.path.startsWith(path + "::"))) {
                link.path = link.path.replaceAll(path, exposed);
                break;
            }
        }
        return move(link);
    }

    read(this: mut<Reader>, folder: string, specifier: string): Library {
        const all: string[] = [];
        return this.select(folder, specifier, all);
    }

    select(this: mut<Reader>, folder: string, specifier: string, requested: string[]): Library {
        return this.selectFrom(folder, specifier, requested, folder);
    }

    selectFrom(this: mut<Reader>, folder: string, specifier: string, requested: string[], producer: string): Library {
        let parts = specifier.split("::");
        parts[0] = parts[0].replaceAll("-", "_");
        let lib = selected(folder, parts.join("::"), requested, this, producer);
        this.remember(lib);
        if (!lib.redirect.isEmpty()) {
            const destination: borrow<string> = lib.redirect;
            lib = selected(folder, destination, requested, this, producer);
            this.remember(lib);
        }
        this.register(folder, lib);
        return move(lib);
    }

    register(this: mut<Reader>, folder: string, lib: mut<Library>): void {
        if (lib.error.isEmpty()) {
            this.forwards(folder, lib);
        }
        for (const item of lib.items) {
            if (this.ids.containsKey(item.id)) {
                continue;
            }
            if (!item.field.isEmpty() && !item.link.receiver && item.reason.isEmpty()) {
                const owner = this.ids.get(item.owner);
                const parts = item.path.split("::");
                if (owner !== null) {
                    this.links[owner].fields.push({
                        source: item.name,
                        native: parts[parts.len() - 1],
                        type: item.field,
                        storage: item.fieldForm,
                    });
                }
            }
            if (item.type && standard(lib.module.split("::")[0]) && item.link.parameters.len() === 0) {
                const known = this.standardIds.get(item.path);
                this.standardIds.set(item.path, known === null || known === item.id ? item.id : "");
            }
            const binding = item.binding;
            if (lib.nativeFile && binding !== null) {
                this.ids.set(binding.id, this.links.len());
            }
            this.ids.set(item.id, this.links.len());
            this.links.push(this.linked(item));
        }
    }

    marker(id: string): Marker | null {
        const index = this.ids.get(id);
        if (index === null) {
            return null;
        }
        const link: borrow<Link> = this.links[index];
        if (link.result !== "derive" && link.result !== "attribute") {
            return null;
        }
        return new Marker(id.split("::attribute::")[0], link.path, link.result === "derive");
    }

    identifies(id: string, dependency: string, item: Item): boolean {
        if (!this.ids.containsKey(id)) {
            return false;
        }
        const root = dependency.split("::")[0];
        if (item.link.path.startsWith(root + "::")) {
            const suffix = "::" + item.path;
            const end = item.id.findLast(suffix);
            return end !== null && id === item.id.slice(item.id.start(), end) + "::" + dependency;
        }
        const canonical = this.definitions.get(dependency) ?? dependency;
        return !canonical.isEmpty() && (this.standardIds.get(canonical) ?? "") === id;
    }

    // A binding has a file-specific id. Its conversion, requirements and
    // method path are the defining item's, even across multiple aliases.
    forwardBinding(this: mut<Reader>, alias: string, item: string): boolean {
        const index = this.ids.get(item);
        if (index === null) {
            return false;
        }
        this.ids.set(alias, index);
        return true;
    }

    // Bind the remedy to the same index as the selected item, including forwarded names.
    requireEdge(this: mut<Reader>, lib: Library, message: string): void {
        for (const item of lib.items) {
            const index = this.ids.get(item.id);
            if (index !== null) {
                this.missingEdges.set(index, message);
            }
        }
    }

    missingEdge(id: string): string | null {
        const index = this.ids.get(id);
        return index === null ? null : this.missingEdges.get(index);
    }

    find(id: string): Link | null {
        const index = this.ids.get(id);
        if (index === null) {
            return null;
        }
        return this.links[index].copy();
    }
}

function namedType(doc: Document, item: uint32): boolean {
    const kind = doc.json.key(doc.inner(item));
    return kind === "struct" || kind === "enum" || kind === "type_alias" || kind === "trait";
}

function reference(home: Home, lib: Library, homes: Homes, exported: boolean): Reference {
    const path = homes.paths.get(home.item) ?? home.path;
    const module = homes.owners.get(home.item) ?? home.module;
    return new Reference(module, spelling(home.name), lib.instance + "::" + path, exported);
}

// Keep the owner and its members together. Only canonical homes supply a type id.
function collect(lib: mut<Library>, doc: Document, homes: Homes, requested: string[]): void {
    let names = new Set<string>();
    let repeated = new Set<string>();
    let written = new Set<string>();
    let conflicts = new Set<string>();
    let wanted = new Set<string>();
    let types = new Set<string>();
    for (const name of requested) {
        wanted.insert(name);
    }
    for (const home of homes.entries) {
        if (home.module !== lib.module || doc.json.key(doc.inner(home.item)) === "module") {
            continue;
        }
        const name = homes.sourceName(doc, home);
        if (homes.derives.contains(home.path)) {
            const kind = doc.json.key(doc.inner(home.item));
            if (home.item !== 0 && kind !== "proc_macro" && kind !== "trait") {
                conflicts.insert(home.path);
            }
        }
        if (!names.insert(name)) {
            repeated.insert(name);
        }
    }
    let again = true;
    while (again) {
        again = false;
        for (const home of homes.entries) {
            if (lib.module === "core" && home.module === "core" && attribute(home.name)) {
                continue;
            }
            if (home.module !== lib.module || doc.json.key(doc.inner(home.item)) === "module") {
                continue;
            }
            const name = homes.sourceName(doc, home);
            if (
                requested.len() !== 0 &&
                !wanted.contains(name) &&
                (!types.contains(home.path) || name !== spelling(home.name))
            ) {
                continue;
            }
            if (!written.insert(name)) {
                continue;
            }
            if (homes.derives.contains(home.path) && !conflicts.contains(home.path)) {
                const marker = new Marker(lib.instance, home.path, true);
                lib.add(marker.describe(name));
            } else if (home.item === 0 && homes.redirects.containsKey(home.path)) {
                const exported = requested.len() === 0 || wanted.contains(name);
                lib.forwards.push(new Forward(name, homes.redirects.get(home.path) ?? "", exported, home.path));
            } else if (repeated.contains(name)) {
                let item = new Item(lib.instance, name, home.path, "");
                item.reason = "multiple Rust items have this spelling";
                lib.add(move(item));
            } else if (namedType(doc, home.item) && (homes.paths.get(home.item) ?? "") !== home.path) {
                let row = reference(home, lib, homes, true);
                const owner = row.module;
                if (owner !== null && owner === lib.module) {
                    wanted.insert(spelling(homes.names.get(home.item) ?? ""));
                }
                lib.references.push(move(row));
            } else {
                const first = lib.items.len();
                describeItem(lib, doc, homes, home, name);
                for (let i = first; i < lib.items.len(); i += 1) {
                    for (const path of lib.items[i].dependencies) {
                        types.insert(path);
                    }
                }
            }
            again = requested.len() !== 0;
        }
    }
    // A re-export supplies the public name only. Signatures in this module still need a local import.
    for (const row of lib.references) {
        if (row.exported) {
            written.remove(row.name);
        }
    }
    importedTypes(lib, doc, homes, types, written);
}

function importedTypes(
    lib: mut<Library>,
    doc: Document,
    homes: Homes,
    types: Set<string>,
    written: mut<Set<string>>,
): void {
    for (const entry of lib.standards) {
        if (!types.contains(entry.key)) {
            continue;
        }
        const parts = entry.key.split("::");
        const name = spelling(parts[parts.len() - 1]);
        if (!written.insert(name)) {
            lib.code = "RUST_LINK";
            lib.error = "Ambiguous type " + name + " in " + lib.module;
            return;
        }
        lib.references.push(new Reference(null, name, entry.value, false));
    }
    for (let i: uint32 = 0; i < lib.forwards.len(); i += 1) {
        if (types.contains(lib.forwards[i].exposed)) {
            lib.forwards[i].local = true;
        }
    }
    if (types.contains("alloc::ffi::c_str::CString") && written.insert("CString")) {
        lib.forwards.push(new Forward("CString", "alloc::ffi::c_str::CString", false, "std::ffi::CString"));
    }
    for (const home of homes.entries) {
        if (home.module === lib.module && home.item !== 0) {
            continue;
        }
        if (!types.contains(home.path)) {
            continue;
        }
        const name = homes.sourceName(doc, home);
        if (home.item === 0 && homes.redirects.containsKey(home.path) && written.insert(name)) {
            lib.forwards.push(new Forward(name, homes.redirects.get(home.path) ?? "", false, home.path));
        }
        if (!namedType(doc, home.item) || (homes.paths.get(home.item) ?? "") !== home.path || !written.insert(name)) {
            continue;
        }
        let row = reference(home, lib, homes, false);
        lib.references.push(move(row));
    }
}
