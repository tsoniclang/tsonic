import { replace } from "lang:storage";
import type { Document } from "./packages/document";
import { Spellings } from "./packages/identity";
import { Marker, constructors } from "./markers";
import { Assemblies, Assembly, Stamp } from "./packages/assemblies";
import { Inputs } from "./packages/record";
import { Item, Link, SourceBinding } from "./links";
import { Omission } from "./reasons";
import { Group } from "./overloads";
import { head, arrayHead, arrayMember, enumConstructor } from "./homes";
import { base, contracts, ownership, valueType } from "./interfaces";
import { fieldType } from "./packages/signatures";
import { fieldItem } from "./signatures";
import { locate, Scope } from "./find";

// The private alias of an omitted input names its type. The outer
// parameter mode belongs only to the published member and its key.
function inputType(form: string): string {
    if (!form.startsWith("mut<") && !form.startsWith("owned<")) {
        return form;
    }
    const open = form.find("<");
    const close = form.findLast(">");
    if (open === null || close === null) {
        throw new Error("Incomplete input mode");
    }
    return form.slice(form.next(open) ?? close, close);
}

function arrayItems(rows: mut<Item[]>): void {
    rows.push(arrayHead());
    rows.push(arrayMember("get", "get(index: int32): T;"));
    rows.push(arrayMember("set", "set(index: int32, value: T): void;"));
    rows.push(arrayMember("toList", "toList(): T[];"));
    rows.push(arrayMember("length", "length(): int32;"));
}

export class Library {
    readonly module: string;
    content: string;
    items: Item[];
    bindings: SourceBinding[];
    omissions: Omission[];
    references: Item[];
    private known: Set<string>;
    private signatures: Set<string>;
    error: string;
    constructor(module: string) {
        this.module = module;
        this.content = "";
        this.items = [];
        this.bindings = [];
        this.omissions = [];
        this.references = [];
        this.known = new Set<string>();
        this.signatures = new Set<string>();
        this.error = "";
    }

    array(this: mut<Library>): void {
        if (this.known.insert("Array")) {
            arrayItems(this.items);
        }
    }

    include(this: mut<Library>, scope: Scope, path: string, names: string[], owner: string, ownership: string): void {
        const source: borrow<Assembly> = scope.source;
        const row = source.members.names.get(path);
        if (row === null) {
            throw new Error("Missing " + path);
        }
        if (source.attrs.has(row * 32 + 3, "System.Runtime.CompilerServices.IsByRefLikeAttribute")) {
            throw new Error("A byref-like type needs a scoped conversion");
        }
        this.content += source.content;
        const dependency = this.module.startsWith("reference/");
        const inherited = owner !== source.id + "::" + path;
        if (!inherited) {
            this.items.push(head(source, path, scope.names, ownership));
            this.known.insert(path);
        }
        const direct = !dependency && !inherited;
        const project = source.project && direct;
        // An explicit owner can bind the CLR identity without importing project members.
        if (project || (direct && !ownership.isEmpty())) {
            const name = scope.names.name(path);
            let link = new Link(source.id, path, "", 0);
            link.unmanaged = scope.names.unmanaged(path);
            link.result = ownership;
            let definition = new SourceBinding(null, name, "class", 0, move(link));
            const stop = source.doc.limit(2, row, 4, 4);
            for (let i = source.doc.get(2, row, 4); project && i < stop; i += 1) {
                if ((source.doc.get(4, i, 0) & 23) === 6) {
                    const field = source.doc.text(4, i, 1);
                    try {
                        definition.fields.set(field, fieldType(source.doc, i).native());
                    } catch (error) {
                        this.omissions.push(new Omission(owner + "::" + field, owner, field, error.message));
                    }
                }
            }
            this.bindings.push(move(definition));
        }
        let group = new Group();
        const fields = source.doc.limit(2, row, 4, 4);
        for (let i = source.doc.get(2, row, 4); i < fields; i += 1) {
            const name = source.doc.text(4, i, 1);
            if (dependency && (source.doc.get(4, i, 0) & 16) !== 0) {
                continue;
            }
            if (name === "value__" && !inherited && !dependency && base(source.doc, row) === "System.Enum") {
                group.add(enumConstructor(source, path, i));
                continue;
            }
            if ((source.doc.get(4, i, 0) & 7) !== 6 || !selected(names, name) || name === "value__") {
                continue;
            }
            try {
                group.add(fieldItem(scope, path, i));
            } catch (error) {
                this.omissions.push(new Omission(owner + "::" + name, owner, name, error.message));
            }
        }
        const end = source.doc.limit(2, row, 5, 6);
        for (let i = source.doc.get(2, row, 5); i < end; i += 1) {
            if ((source.doc.get(6, i, 2) & 7) !== 6) {
                continue;
            }
            const name = source.doc.text(6, i, 3);
            if (dependency && (source.doc.get(6, i, 2) & 16) !== 0) {
                continue;
            }
            if ((inherited || dependency) && name === ".ctor") {
                continue;
            }
            if (!selected(names, name)) {
                continue;
            }
            group.read(scope, path, i, project);
        }
        while (group.bindings.len() > 0) {
            const binding = group.bindings.pop();
            if (binding !== null) {
                this.bindings.push(move(binding));
            }
        }
        if (!dependency && !inherited && valueType(source.doc, row) && base(source.doc, row) !== "System.Enum") {
            group.defaultConstructor(source, path);
        }
        this.publish(group, owner, inherited);
    }

    private publish(this: mut<Library>, group: mut<Group>, owner: string, inherited: boolean): void {
        group.select();
        while (group.items.len() > 0) {
            let item = group.items.pop();
            if (item === null) {
                break;
            }
            const fresh = this.signatures.insert(owner + "::" + item.key);
            if (inherited) {
                if (!fresh) {
                    continue;
                }
                item.owner = owner;
                item.id = owner + "::base::" + item.id;
            }
            if (item.reason.isEmpty()) {
                this.items.push(move(item));
            } else {
                let omission = new Omission(item.id, item.owner, item.name, item.reason);
                let forms: string[] = [];
                for (const form of item.forms) {
                    forms.push(inputType(form));
                }
                omission.forms = move(forms);
                this.omissions.push(move(omission));
            }
        }
        while (group.omissions.len() > 0) {
            let row = group.omissions.pop();
            if (row === null) {
                continue;
            }
            if (!inherited) {
                this.omissions.push(move(row));
                continue;
            }
            // An omitted inherited overload belongs to the same visible
            // type as a selected one. Keep its declaring token in the id.
            let inheritedRow = new Omission(owner + "::base::" + row.id, owner, row.name, row.reason);
            inheritedRow.forms = replace(row.forms, null);
            this.omissions.push(move(inheritedRow));
        }
    }

    private dependency(set: Assemblies, path: string): uint32 {
        const index = locate(set, path);
        if (index === null) {
            throw new Error("Missing referenced type " + path);
        }
        const source: borrow<Assembly> = set.rows[index];
        const row = source.members.names.get(path) ?? 0;
        if (base(source.doc, row) === "System.MulticastDelegate") {
            throw new Error("Callback lifetime and thread are not established for " + path);
        }
        if (source.attrs.has(row * 32 + 3, "System.Runtime.CompilerServices.IsByRefLikeAttribute")) {
            throw new Error("A byref-like type needs a scoped conversion " + path);
        }
        return index;
    }

    close(this: mut<Library>, set: Assemblies): void {
        const names = new Spellings(set.spellings, this.module);
        let keep: Item[] = [];
        while (this.items.len() > 0) {
            let item = this.items.pop();
            if (item === null) {
                break;
            }
            try {
                for (const path of item.link.references) {
                    if (path !== "Array") {
                        this.dependency(set, path);
                    }
                }
            } catch (error) {
                this.omissions.push(new Omission(item.id, item.owner, item.name, error.message));
                continue;
            }
            keep.push(move(item));
        }
        while (keep.len() > 0) {
            let item = keep.pop();
            if (item !== null) {
                this.items.push(move(item));
            }
        }
        for (let i: uint32 = 0; i < this.items.len(); i += 1) {
            for (const path of this.items[i].link.references) {
                if (this.known.contains(path)) {
                    continue;
                }
                if (path === "Array") {
                    arrayItems(this.references);
                } else {
                    const index = this.dependency(set, path);
                    let reference = head(set.rows[index], path, names, ownership(set, path));
                    reference.name = names.local(path);
                    this.references.push(move(reference));
                    this.content += set.rows[index].content;
                }
                this.known.insert(path);
            }
        }
    }
}

function selected(names: string[], name: string): boolean {
    if (names.len() === 0 || name === ".ctor") {
        return true;
    }
    for (const target of names) {
        if (target === name || "get_" + target === name || "set_" + target === name) {
            return true;
        }
        if ((target === "get" && name === "get_Item") || (target === "set" && name === "set_Item")) {
            return true;
        }
    }
    return false;
}

export class Reader {
    assemblies: Assemblies;
    constructor(bytes: uint32, work: uint32) {
        this.assemblies = new Assemblies(bytes, work);
    }
    marker(space: string, name: string): Marker[] {
        const path = space + "." + name + "Attribute";
        const index = locate(this.assemblies, path);
        if (index === null) {
            throw new Error("Missing attribute " + path);
        }
        const source: borrow<Assembly> = this.assemblies.rows[index];
        return constructors(source, path);
    }
    open(this: mut<Reader>, inputs: Inputs): Map<string, Stamp> {
        let stamps = new Map<string, Stamp>();
        for (let i: uint32 = 0; i < inputs.files.len(); i += 1) {
            const file = inputs.files[i];
            if (file.role === "compile" && !stamps.containsKey(file.path)) {
                stamps.set(file.path, this.assemblies.add(file.path, i < inputs.trusted));
            }
        }
        for (const file of inputs.files) {
            if (!stamps.containsKey(file.path)) {
                stamps.set(file.path, this.assemblies.runtime(file.path));
            }
        }
        return move(stamps);
    }
    private surface(this: mut<Reader>, lib: mut<Library>, index: uint32, path: string, members: string[]): void {
        const owner = this.assemblies.rows[index].id + "::" + path;
        const names = new Spellings(this.assemblies.spellings, lib.module);
        let pending: string[] = [path];
        let seen = new Set<string>();
        for (let i: uint32 = 0; i < pending.len(); i += 1) {
            const current = pending[i];
            if (!seen.insert(current)) {
                continue;
            }
            const at = i === 0 ? index : locate(this.assemblies, current);
            if (at === null) {
                continue;
            }
            const doc: borrow<Document> = this.assemblies.rows[at].doc;
            const row = this.assemblies.rows[at].members.names.get(current) ?? 0;
            const isInterface = (doc.get(2, row, 0) & 32) !== 0;
            const cost = doc.count(6) + (isInterface ? doc.count(9) : 0);
            if (cost > this.assemblies.work) {
                throw new Error("Member work budget exhausted");
            }
            this.assemblies.work -= cost;
            const scope = new Scope(this.assemblies.rows[at], names);
            if (current === "System.Enum" && i > 0) {
                lib.include(scope, current, ["ToString"], owner, "");
                continue;
            }
            lib.include(scope, current, members, owner, i === 0 ? ownership(this.assemblies, path) : "");
            const parent = base(doc, row);
            if (!parent.isEmpty() && parent !== "System.Object" && parent !== "System.ValueType") {
                if (parent !== "System.Enum" || selected(members, "ToString")) {
                    pending.push(parent);
                }
            }
            if (isInterface) {
                for (const name of contracts(doc, row)) {
                    pending.push(name);
                }
            }
        }
    }

    // A referenced receiver is a private module. Resolve each concrete
    // identity once, even for cycles between a factory and its products.
    dependencies(this: mut<Reader>, modules: mut<Library[]>, members: string[]): void {
        if (members.len() === 0) {
            return;
        }
        let seen = new Set<string>();
        for (const module of modules) {
            for (const item of module.items) {
                if (item.type) {
                    seen.insert(item.id);
                }
            }
        }
        for (let i: uint32 = 0; i < modules.len(); i += 1) {
            for (let j: uint32 = 0; j < modules[i].references.len(); j += 1) {
                if (!modules[i].references[j].type) {
                    continue;
                }
                const id = modules[i].references[j].id;
                const path = modules[i].references[j].link.owner;
                if (path === "System.Array" || !seen.insert(id)) {
                    continue;
                }
                const index = locate(this.assemblies, path);
                if (index === null) {
                    throw new Error("Missing referenced type " + path);
                }
                let dependency = new Library("reference/" + id);
                this.surface(dependency, index, path, members);
                dependency.close(this.assemblies);
                modules.push(move(dependency));
            }
        }
    }

    read(this: mut<Reader>, space: string, types: string[], members: string[]): Library {
        let lib = new Library(space);
        for (const name of types) {
            const requested = space + "." + name;
            if (requested === "System.ClrArray") {
                const index = locate(this.assemblies, "System.Array");
                if (index === null) {
                    lib.error = "Missing System.Array";
                    return move(lib);
                }
                lib.content += this.assemblies.rows[index].content;
                lib.array();
                continue;
            }
            try {
                const path = this.assemblies.spellings.imported(space, name);
                const index = locate(this.assemblies, path);
                if (index !== null && this.assemblies.rows[index].project !== space.startsWith("source/")) {
                    throw new Error("Missing public type " + name + " in " + space);
                }
                if (index === null) {
                    const attribute = path + "Attribute";
                    const actual = locate(this.assemblies, attribute);
                    if (actual === null || this.assemblies.rows[actual].project) {
                        throw new Error("Missing public type " + path);
                    }
                    const choices = this.marker(space, name);
                    for (const marker of choices) {
                        lib.items.push(marker.describe(name));
                    }
                    lib.content += this.assemblies.rows[actual].content;
                    continue;
                }
                this.surface(lib, index, path, members);
            } catch (error) {
                lib.omissions.push(new Omission(requested, "", name, error.message));
            }
        }
        try {
            lib.close(this.assemblies);
        } catch (error) {
            lib.error = error.message;
        }
        if (lib.items.len() === 0 && space.startsWith("source/")) {
            for (const source of this.assemblies.rows) {
                if (source.project) {
                    lib.content += source.content;
                }
            }
        } else if (lib.items.len() === 0) {
            let present = false;
            for (const source of this.assemblies.rows) {
                for (const path of source.members.paths) {
                    if (path.startsWith(space + ".")) {
                        present = true;
                        lib.content += source.content;
                        break;
                    }
                }
            }
            if (!present) {
                lib.error = "Missing namespace " + space;
            }
        }
        return move(lib);
    }
}
