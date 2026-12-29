import { Json } from "./json";

export class Document {
    readonly json: Json;
    private index: Map<string, uint32>;
    private paths: Map<string, uint32>;
    readonly root: uint32;
    readonly version: string;

    constructor(json: owned<Json>) {
        this.version = json.field(json.root, "format_version");
        let items = rows(json, "index");
        this.paths = rows(json, "paths");
        this.root = items.get(json.field(json.root, "root")) ?? 0;
        this.index = move(items);
        this.json = move(json);
    }

    scalarAliases(result: mut<Map<string, string>>): void {
        const j: borrow<Json> = this.json;
        for (const row of j.children(j.get(j.root, "index"))) {
            const inner = this.inner(row);
            if (j.key(inner) !== "type_alias" || j.field(row, "crate_id") !== "0") {
                continue;
            }
            if (j.first(j.get(j.get(inner, "generics"), "params")) !== 0) {
                continue;
            }
            const primitive = this.primitive(j.field(row, "id"), result);
            if (!primitive.isEmpty()) {
                result.set(this.canonical(j.field(row, "id")), primitive);
            }
        }
    }

    usesAliases(crate: string): boolean {
        const j: borrow<Json> = this.json;
        for (const row of j.children(j.get(j.root, "paths"))) {
            if (j.field(row, "kind") !== "type_alias") {
                continue;
            }
            if (j.text(j.first(j.get(row, "path"))) === crate) {
                return true;
            }
        }
        return false;
    }

    // Keep aliases of a raw pointer transparent to every projection.
    pointer(type: uint32): uint32 {
        const j: borrow<Json> = this.json;
        let row = j.first(type);
        if (j.key(row) === "raw_pointer") {
            return row;
        }
        if (j.key(row) !== "resolved_path") {
            return 0;
        }
        let seen = new Set<string>();
        while (j.key(row) === "resolved_path") {
            const id = j.field(row, "id");
            const alias = this.inner(this.item(id));
            if (j.key(alias) !== "type_alias" || j.first(j.get(j.get(alias, "generics"), "params")) !== 0) {
                return 0;
            }
            if (!seen.insert(id)) {
                return 0;
            }
            row = j.first(j.get(alias, "type"));
        }
        return j.key(row) === "raw_pointer" ? row : 0;
    }

    primitive(id: string, aliases: Map<string, string>): string {
        const j: borrow<Json> = this.json;
        let current = id;
        let visited = new Set<string>();
        while (!current.isEmpty() && visited.insert(current)) {
            const inner = this.inner(this.item(current));
            if (inner === 0) {
                return aliases.get(this.canonical(current)) ?? "";
            }
            if (j.key(inner) !== "type_alias" || j.first(j.get(j.get(inner, "generics"), "params")) !== 0) {
                return "";
            }
            const target = j.get(inner, "type");
            const scalar = j.field(target, "primitive");
            if (!scalar.isEmpty()) {
                return scalar;
            }
            current = j.field(j.get(target, "resolved_path"), "id");
        }
        return "";
    }

    item(id: string): uint32 {
        return this.index.get(id) ?? 0;
    }
    inner(item: uint32): uint32 {
        return this.json.first(this.json.get(item, "inner"));
    }
    kind(id: string): string {
        return this.json.field(this.paths.get(id) ?? 0, "kind");
    }
    canonical(id: string): string {
        const row = this.paths.get(id) ?? 0;
        let parts: string[] = [];
        for (const name of this.json.children(this.json.get(row, "path"))) {
            parts.push(this.json.text(name));
        }
        return parts.join("::");
    }
}

function rows(json: Json, name: string): Map<string, uint32> {
    let result = new Map<string, uint32>();
    for (const row of json.children(json.get(json.root, name))) {
        result.set(json.key(row), row);
    }
    return move(result);
}
