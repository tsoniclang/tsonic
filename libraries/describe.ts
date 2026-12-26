import { documentation } from "./tool";
import { Json } from "./json";
import { Document } from "./document";
import { Homes } from "./homes";
import { Library, Link } from "./links";
import { describeItem, wrappers } from "./shapes";

export function describe(module: string, rows: owned<string[]>): Library {
    let lib = new Library(module);
    if (rows.count < 4 || !rows[0].isEmpty) {
        lib.code = "RUST_LINK";
        lib.error = rows.count === 0 ? "missing documentation" : rows[0];
        return move(lib);
    }
    const count = uint32.parse(rows[3]);
    if (count === null || count > rows.count - 4) {
        lib.code = "RUST_LINK";
        lib.error = "invalid input file count";
        return move(lib);
    }
    lib.instance = rows[1];
    lib.content = rows[2];
    for (let i: uint32 = 0; i < count; i += 1) { lib.files.add(rows[4 + i]); }
    const doc = new Document(new Json(move(rows), count + 4));
    if (doc.version !== "60") {
        lib.code = "RUST_VERSION";
        lib.error = "Expected rustdoc JSON format 60, found " + doc.version;
        return move(lib);
    }
    const homes = new Homes(doc, module.split("::")[0]);
    if (doc.root === 0 || !homes.modules.has(module)) {
        lib.code = "RUST_LINK";
        lib.error = "No public Rust module " + module;
        return move(lib);
    }
    for (const home of homes.entries) {
        if (home.module === module) { describeItem(lib, doc, homes, home); }
    }
    wrappers(lib);
    return move(lib);
}

export class Reader {
    private ids: Map<string, uint32>;
    private links: Link[];

    constructor() {
        this.ids = new Map<string, uint32>();
        this.links = [];
    }

    read(this: mut<Reader>, folder: string, specifier: string): Library {
        let parts = specifier.split("::");
        parts[0] = parts[0].replaceAll("-", "_");
        let lib = describe(parts.join("::"), documentation(folder, parts[0]));
        for (const item of lib.items) {
            if (this.ids.has(item.id)) { continue; }
            this.ids.set(item.id, this.links.count);
            this.links.add(item.link.copy());
        }
        return move(lib);
    }

    find(id: string): Link | null {
        const index = this.ids.get(id);
        if (index === null) { return null; }
        return this.links[index].copy();
    }
}
