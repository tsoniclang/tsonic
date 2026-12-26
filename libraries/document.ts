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

    item(id: string): uint32 { return this.index.get(id) ?? 0; }
    inner(item: uint32): uint32 { return this.json.first(this.json.get(item, "inner")); }
    kind(id: string): string { return this.json.field(this.paths.get(id) ?? 0, "kind"); }
    canonical(id: string): string {
        const row = this.paths.get(id) ?? 0;
        let parts: string[] = [];
        for (const name of this.json.children(this.json.get(row, "path"))) { parts.add(this.json.text(name)); }
        return parts.join("::");
    }
}

function rows(json: Json, name: string): Map<string, uint32> {
    let result = new Map<string, uint32>();
    for (const row of json.children(json.get(json.root, name))) { result.set(json.key(row), row); }
    return move(result);
}
