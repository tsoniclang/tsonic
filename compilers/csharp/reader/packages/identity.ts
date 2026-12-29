import { publicToken } from "./assets";
import { Document } from "./document";

export function hex(value: uint32): string {
    const digits: string[] = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "a", "b", "c", "d", "e", "f"];
    return digits[value >> 4] + digits[value & 15];
}

export function assembly(doc: Document, reference: uint32): string {
    const table: uint32 = reference === 0 ? 32 : 35;
    const row: uint32 = reference === 0 ? 1 : reference;
    const offset: uint32 = reference === 0 ? 1 : 0;
    let version: string[] = [];
    for (let i: uint32 = 0; i < 4; i += 1) {
        version.push(`${doc.get(table, row, offset + i)}`);
    }
    const name = doc.text(table, row, offset + 6);
    const culture = doc.text(table, row, offset + 7);
    let key = doc.blob(doc.get(table, row, offset + 5));
    let token = "";
    while (key.at < key.end) {
        token += hex(key.take());
    }
    if (!token.isEmpty() && (doc.get(table, row, offset + 4) & 1) !== 0) {
        token = publicToken(token);
    }
    return name + "," + version.join(".") + "," + culture + "," + token;
}

export function qualified(doc: Document, table: uint32, row: uint32): string {
    let current = row;
    let suffix = "";
    for (let depth: uint32 = 0; depth < 64; depth += 1) {
        const name = doc.text(table, current, 1) + suffix;
        const scope = table === 1 ? doc.get(1, current, 0) : 0;
        const outer = table === 2 ? (doc.nested.get(current) ?? 0) : (scope & 3) === 3 ? scope >> 2 : 0;
        if (outer === 0) {
            const space = doc.text(table, current, 2);
            return space.isEmpty() ? name : space + "." + name;
        }
        current = outer;
        suffix = "+" + name;
    }
    throw new Error("Invalid nested type chain");
}

// The stem includes the namespace. A suffix belongs only to a family
// containing several different CLR arities, even across references.
export class TypeNames {
    unmanaged: Map<string, string>;
    private files: Map<string, string>;
    private collisions: Set<string>;
    private paths: Map<string, uint32>;
    private first: Map<string, string>;
    private multiple: Set<string>;
    private generic: Map<string, string>;

    constructor() {
        this.unmanaged = new Map<string, string>();
        this.files = new Map<string, string>();
        this.collisions = new Set<string>();
        this.paths = new Map<string, uint32>();
        this.first = new Map<string, string>();
        this.multiple = new Set<string>();
        this.generic = new Map<string, string>();
    }

    add(this: mut<TypeNames>, path: string): void {
        const position = this.paths.len();
        if (!this.paths.containsKey(path)) {
            this.paths.set(path, position);
        }
        const parts = path.split("\u0060");
        const generic = parts.len() === 2 && parseUint32(parts[1]) !== null;
        const raw = generic ? parts[0] : path;
        const stem = raw.replaceAll("+", "_");
        const prior = this.first.get(stem);
        if (prior !== null && prior.split("\u0060")[0] !== raw) {
            this.collisions.insert(stem);
        }
        if (prior !== null && prior !== path) {
            this.multiple.insert(stem);
        }
        if (prior === null || !generic) {
            this.first.set(stem, path);
        }
        if (generic) {
            this.generic.set(stem + "_" + parts[1], path);
        }
    }

    resolve(request: string): string {
        const match = this.first.get(request);
        const overload = this.generic.get(request);
        if (this.collisions.contains(request)) {
            throw new Error("Projected spelling collides for " + request);
        }
        if (overload !== null && this.multiple.contains(overload.split("\u0060")[0].replaceAll("+", "_"))) {
            if (this.collisions.contains(overload.split("\u0060")[0].replaceAll("+", "_"))) {
                throw new Error("Projected spelling collides for " + request);
            }
            if (match !== null) {
                throw new Error("Projected spelling collides for " + request);
            }
            return overload;
        }
        if (match === null) {
            return request;
        }
        if (match.contains("\u0060") && this.multiple.contains(request)) {
            throw new Error("Select an arity for " + request);
        }
        return match;
    }

    expose(this: mut<TypeNames>, space: string, path: string, unmanaged: string): void {
        this.unmanaged.set(space + "\u0000" + path, unmanaged);
        const names = this.spelling(path).split(".");
        const key = space + "\u0000" + names[names.len() - 1];
        const previous = this.files.get(key);
        this.files.set(key, previous === null || previous === path ? path : "");
    }

    imported(space: string, name: string): string {
        if (!space.startsWith("source/")) {
            return this.resolve(space + "." + name);
        }
        const path = this.files.get(space + "\u0000" + name);
        if (path === null) {
            throw new Error("Missing public type " + name + " in " + space);
        }
        if (path.isEmpty()) {
            throw new Error("Ambiguous public type " + name + " in " + space);
        }
        this.check(path);
        return path;
    }

    private spelling(path: string): string {
        const parts = path.split("\u0060");
        const generic = parts.len() === 2 && parseUint32(parts[1]) !== null;
        const stem = (generic ? parts[0] : path).replaceAll("+", "_");
        const full = generic && this.multiple.contains(stem) ? stem + "_" + parts[1] : stem;
        return full;
    }

    private check(path: string): string {
        const full = this.spelling(path);
        if (this.resolve(full) !== path) {
            throw new Error("Projected spelling collides for " + full);
        }
        return full;
    }

    name(space: string, path: string): string {
        const full = this.check(path);
        const names = full.split(".");
        const name = names[names.len() - 1];
        if (space.startsWith("source/")) {
            const exposed = this.files.get(space + "\u0000" + name);
            if (exposed !== null && exposed === path) {
                return name;
            }
        } else if (space + "." + name === full) {
            return name;
        }
        return this.local(space, path);
    }

    local(space: string, path: string): string {
        const position = this.paths.get(path);
        if (position === null) {
            throw new Error("Missing referenced type " + path);
        }
        let alias = `__clr${position}`;
        while (
            this.files.containsKey(space + "\u0000" + alias) ||
            this.first.containsKey(space + "." + alias) ||
            this.generic.containsKey(space + "." + alias)
        ) {
            alias += "_";
        }
        return alias;
    }
}

// Only a type's private name depends on the module mentioning it.
// The identity carried by the reference and the link never changes.
export class Spellings {
    private readonly index: borrow<TypeNames, index>;
    private readonly space: string;
    constructor(index: TypeNames, space: string) {
        this.index = index;
        this.space = space;
    }
    unmanaged(path: string): string {
        return this.index.unmanaged.get(this.space + "\u0000" + path) ?? "never";
    }
    local(path: string): string {
        return this.index.local(this.space, path);
    }
    name(path: string): string {
        return this.index.name(this.space, path);
    }
}
