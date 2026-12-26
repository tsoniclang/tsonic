import { Assemblies, Assembly } from "./packages/assemblies";
import { Inputs } from "./packages/record";
import { Item } from "./links";
import { Omission } from "./reasons";
import { Group } from "./overloads";
import { head } from "./homes";
import { locate } from "./find";

export class Library {
    readonly module: string;
    instance: string;
    content: string;
    items: Item[];
    omissions: Omission[];
    files: string[];
    error: string;
    constructor(module: string) {
        this.module = module;
        this.instance = "net11.0";
        this.content = "";
        this.items = [];
        this.omissions = [];
        this.files = [];
        this.error = "";
    }

    include(this: mut<Library>, source: Assembly, path: string, names: string[]): void {
        const row = source.members.names.get(path);
        if (row === null) { throw new Error("Missing " + path); }
        this.files.add(source.path);
        this.content += source.content;
        this.items.add(head(source, path));
        let group = new Group();
        const end = source.doc.limit(2, row, 5, 6);
        for (let i = source.doc.get(2, row, 5); i < end; i += 1) {
            if ((source.doc.get(6, i, 2) & 7) !== 6) { continue; }
            const name = source.doc.text(6, i, 3);
            if (!selected(names, name)) { continue; }
            group.read(source, path, i);
        }
        while (group.items.count > 0) {
            let item = group.items.pop();
            if (item === null) { break; }
            if (item.reason.isEmpty) { this.items.add(move(item)); }
            else { this.omissions.add(new Omission(item.id, item.owner, item.name, item.reason)); }
        }
        while (group.omissions.count > 0) {
            let row = group.omissions.pop();
            if (row !== null) { this.omissions.add(move(row)); }
        }
    }
}

function selected(names: string[], name: string): boolean {
    if (names.count === 0 || name === ".ctor") { return true; }
    for (const target of names) {
        if (target === name || "get_" + target === name || "set_" + target === name) { return true; }
        if (target === "get" && name === "get_Item" || target === "set" && name === "set_Item") { return true; }
    }
    return false;
}

export class Reader {
    assemblies: Assemblies;
    constructor(bytes: uint32, work: uint32) { this.assemblies = new Assemblies(bytes, work); }
    open(this: mut<Reader>, inputs: Inputs): void {
        for (let i: uint32 = 0; i < inputs.files.count; i += 1) { this.assemblies.add(inputs.files[i], i < inputs.trusted); }
    }
    read(this: mut<Reader>, space: string, types: string[], members: string[]): Library {
        let lib = new Library(space);
        for (const name of types) {
            const path = space + "." + name;
            try {
                const index = locate(this.assemblies, path);
                if (index === null) { throw new Error("Missing public type " + path); }
                const cost = this.assemblies.rows[index].doc.count(6);
                if (cost > this.assemblies.work) { throw new Error("Member work budget exhausted"); }
                this.assemblies.work -= cost;
                lib.include(this.assemblies.rows[index], path, members);
            } catch (error) { lib.omissions.add(new Omission(path, "", name, error.message)); }
        }
        if (lib.items.count === 0) { lib.error = "No selected types in " + space; }
        return move(lib);
    }
}
