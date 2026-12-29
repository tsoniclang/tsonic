import { resolve } from "node:path";
import { Tools } from "./cargo";
import { attribute, markers, Marker } from "./markers";
import { Json } from "./json";
import { spelling } from "./signatures";
import { application, documentation } from "./tool";
import { Document } from "./document";
import { Home, Homes } from "./homes";
import { Crate, Library, Link, Reference, Item, Forward } from "./links";
import { describeItem, wrappers } from "./shapes";

function header(lib: mut<Library>, rows: string[]): uint32 {
    if (rows.len() < 7 || !rows[0].isEmpty()) {
        lib.code = "RUST_LINK";
        lib.error = rows.len() === 0 ? "missing documentation" : rows[0];
        return 0;
    }
    const count = parseUint32(rows[3]);
    if (count === null || count > rows.len() - 7) {
        lib.code = "RUST_LINK";
        lib.error = "invalid input file count";
        return 0;
    }
    lib.instance = rows[1];
    lib.content = rows[2];
    if (!rows[4].isEmpty()) {
        lib.crate = new Crate(rows[4], rows[5], rows[6]);
    }
    return count + 7;
}

function selected(folder: string, module: string, requested: string[], reader: mut<Reader>, producer: string): Library {
    const root = module.split("::")[0];
    const reason = reader.tools.missing(folder, root !== "std" && root !== "core" && root !== "alloc");
    if (reason !== null) {
        let refused = new Library(module);
        refused.code = "RUST_VERSION";
        refused.error = reason;
        return move(refused);
    }
    const modules: string[] = [module];
    reader.folder = folder;
    let result = indexed(root, documentation(folder, root, producer), modules, requested, reader);
    return result.remove(0);
}

export function applicationModules(folder: string, modules: string[], reader: mut<Reader>): Library[] {
    reader.folder = folder;
    let paths: string[] = [];
    for (let i: uint32 = 0; i < modules.len(); i += 2) {
        paths.push("crate::" + modules[i]);
    }
    const all: string[] = [];
    return indexed("crate", application(folder, modules), paths, all, reader);
}

// Only public module declarations in the crate can supply an installed file.
export function installedSource(folder: string, alias: string, file: string, reader: mut<Reader>): Library {
    reader.folder = folder;
    const rows = documentation(folder, alias, folder);
    let lib = new Library(alias);
    const offset = header(lib, rows);
    if (offset === 0) {
        return move(lib);
    }
    for (let i: uint32 = 7; i < offset; i += 1) {
        reader.files.insert(rows[i]);
    }
    const doc = new Document(new Json(move(rows), offset));
    let homes = new Homes(doc, alias);
    homes.nativeFile = true;
    const path = sourceModule(doc, homes, alias, folder, file);
    if (path === null) {
        lib.code = "RUST_LINK";
        lib.error = "Expected one public Rust module for " + file;
        return move(lib);
    }
    lib.module = path;
    const requested: string[] = [];
    let result: Library[] = [];
    result.push(move(lib));
    inspect(doc, homes, requested, reader, result);
    return result.remove(0);
}

function atSource(doc: Document, item: uint32, folder: string, file: string): boolean {
    const span = doc.json.get(item, "span");
    const name = doc.json.field(span, "filename");
    // Cargo invokes rustdoc from the producer, including for path dependencies.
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

// Each crate has one document per inspection. All its reached modules use the same index.
function indexed(
    root: string,
    rows: owned<string[]>,
    modules: string[],
    requested: string[],
    reader: mut<Reader>,
): Library[] {
    let result: Library[] = [];
    let offset: uint32 = 0;
    for (const path of modules) {
        let lib = new Library(path);
        offset = header(lib, rows);
        result.push(move(lib));
    }
    if (offset === 0) {
        return move(result);
    }
    for (let i: uint32 = 7; i < offset; i += 1) {
        reader.files.insert(rows[i]);
    }
    const doc = new Document(new Json(move(rows), offset));
    let homes = new Homes(doc, root);
    homes.nativeFile = root === "crate";
    inspect(doc, homes, requested, reader, result);
    return move(result);
}

function inspect(
    doc: Document,
    homes: mut<Homes>,
    requested: string[],
    reader: mut<Reader>,
    result: mut<Library[]>,
): void {
    const root = result[0].module.split("::")[0];
    for (let i: uint32 = 0; i < result.len(); i += 1) {
        result[i].nativeFile = homes.nativeFile;
    }
    if (doc.version === "60") {
        collectSymbols(doc.json, reader.symbols);
    }
    if (standard(root)) {
        reader.standardHomes(doc, homes);
    } else {
        reader.imports(doc, homes, result);
    }
    homes.partial = reader.partial;
    for (const name of reader.members) {
        homes.members.insert(name);
    }
    for (const crate of ["core", "std"]) {
        if (root === crate || root === "core" || reader.folder.isEmpty() || !doc.usesAliases(crate)) {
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
        reader.indexAliases(doc, root);
    }
    for (const entry of reader.aliases) {
        homes.aliases.set(entry.key, entry.value);
    }
    for (let i: uint32 = 0; i < result.len(); i += 1) {
        inModule(result[i], doc, homes, requested);
        if (result[i].error.isEmpty()) {
            wrappers(result[i], reader.wrapperHomes);
        }
    }
}

function inModule(lib: mut<Library>, doc: Document, homes: Homes, requested: string[]): void {
    const module = lib.module;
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

    constructor() {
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
        this.ids = new Map<string, uint32>();
        this.missingEdges = new Map<uint32, string>();
        this.links = [];
        this.wrapperHomes = new Map<string, string>();
        this.inspected = new Set<string>();
        this.definitions = new Map<string, string>();
        this.standardIds = new Map<string, string>();
        this.exposed = new Map<string, string>();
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
            if (j.field(row, "crate_id") === "0" || homes.imported.containsKey(id)) {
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
            for (let i: uint32 = 0; i < libraries.len(); i += 1) {
                libraries[i].standards.set(path, identity);
            }
        }
    }

    index(this: mut<Reader>, folder: string, root: string): string {
        if (this.inspected.contains(root)) {
            return "";
        }
        let rows = documentation(folder, root, folder);
        let lib = new Library(root);
        const offset = header(lib, rows);
        if (offset === 0) {
            return lib.error;
        }
        for (let i: uint32 = 7; i < offset; i += 1) {
            this.files.insert(rows[i]);
        }
        const doc = new Document(new Json(move(rows), offset));
        if (doc.version !== "60") {
            return "Invalid rustdoc version for " + root;
        }
        const homes = new Homes(doc, root);
        homes.definitions(doc, this.definitions);
        if (root !== "core" && doc.usesAliases("core")) {
            const issue = this.index(folder, "core");
            if (!issue.isEmpty()) {
                return issue;
            }
        }
        this.indexAliases(doc, root);
        return "";
    }

    indexAliases(this: mut<Reader>, doc: Document, root: string): void {
        doc.scalarAliases(this.aliases);
        this.inspected.insert(root);
    }

    private forwards(this: mut<Reader>, folder: string, lib: mut<Library>): void {
        for (let i: uint32 = 0; i < lib.forwards.len(); i += 1) {
            const module = lib.forwards[i].module;
            const issue = this.index(folder, module.split("::")[0]);
            const path = module + "::" + lib.forwards[i].target;
            const resolved = this.definitions.get(path);
            if (!issue.isEmpty() || resolved === null || resolved.isEmpty()) {
                lib.code = "RUST_LINK";
                lib.error = issue.isEmpty() ? "No unique public Rust home for " + path : issue;
                return;
            }
            const visible = lib.forwards[i].exposed;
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
            const destination = lib.redirect;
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
            const name = homes.sourceName(doc, home);
            if (home.module !== lib.module || doc.json.key(doc.inner(home.item)) === "module") {
                continue;
            }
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
        const name = homes.sourceName(doc, home);
        if (!types.contains(home.path)) {
            continue;
        }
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
