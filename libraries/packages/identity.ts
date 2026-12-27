import { publicToken } from "./assets";
import { Document } from "./document";

export function hex(value: uint32): string {
    const digits: string[] = ["0","1","2","3","4","5","6","7","8","9","a","b","c","d","e","f"];
    return digits[value >> 4] + digits[value & 15];
}

export function assembly(doc: Document, reference: uint32): string {
    const table: uint32 = reference === 0 ? 32 : 35;
    const row: uint32 = reference === 0 ? 1 : reference;
    const offset: uint32 = reference === 0 ? 1 : 0;
    let version: string[] = [];
    for (let i: uint32 = 0; i < 4; i += 1) { version.add(`${doc.get(table, row, offset + i)}`); }
    const name = doc.text(table, row, offset + 6);
    const culture = doc.text(table, row, offset + 7);
    let key = doc.blob(doc.get(table, row, offset + 5));
    let token = "";
    while (key.at < key.end) { token += hex(key.take()); }
    if (!token.isEmpty && (doc.get(table, row, offset + 4) & 1) !== 0) { token = publicToken(token); }
    return name + "," + version.join(".") + "," + culture + "," + token;
}

export function qualified(doc: Document, table: uint32, row: uint32): string {
    const name = doc.text(table, row, 1);
    const space = doc.text(table, row, 2);
    return space.isEmpty ? name : space + "." + name;
}

// The stem includes the namespace. A suffix belongs only to a family
// containing several different CLR arities, even across references.
export class Spellings {
    private first: Map<string, string>;
    private multiple: Set<string>;
    private generic: Map<string, string>;

    constructor() {
        this.first = new Map<string, string>();
        this.multiple = new Set<string>();
        this.generic = new Map<string, string>();
    }

    add(this: mut<Spellings>, path: string): void {
        const parts = path.split("\u0060");
        const generic = parts.count === 2 && uint32.parse(parts[1]) !== null;
        const stem = generic ? parts[0] : path;
        const prior = this.first.get(stem);
        if (prior !== null && prior !== path) this.multiple.add(stem);
        if (prior === null || path === stem) this.first.set(stem, path);
        if (generic) this.generic.set(stem + "_" + parts[1], path);
    }

    resolve(request: string): string {
        const match = this.first.get(request);
        const overload = this.generic.get(request);
        if (overload !== null && this.multiple.has(overload.split("\u0060")[0])) {
            if (match !== null) throw new Error("Projected spelling collides for " + request);
            return overload;
        }
        if (match === null) return request;
        if (match !== request && this.multiple.has(request)) throw new Error("Select an arity for " + request);
        return match;
    }

    name(path: string): string {
        const parts = path.split("\u0060");
        const generic = parts.count === 2 && uint32.parse(parts[1]) !== null;
        const stem = generic ? parts[0] : path;
        const full = generic && this.multiple.has(stem) ? stem + "_" + parts[1] : stem;
        if (this.resolve(full) !== path) throw new Error("Projected spelling collides for " + full);
        const names = full.split(".");
        return names[names.count - 1];
    }
}
