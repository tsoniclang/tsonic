import type { ImplicitlyCopyable, mut, uint32 } from "../platform/core.js";
import { createList, type List, rowAt, rowCount } from "../platform/list.js";
import type { TypeId } from "../types/rows/type-rows.js";
import type { Binding } from "./memory.js";

export class Link implements ImplicitlyCopyable {
    readonly external: uint32;
    readonly symbol: string;
    readonly source: string;
    readonly feature: string;
    constructor(external: uint32, symbol: string, source: string, feature: string) {
        this.external = external;
        this.symbol = symbol;
        this.source = source;
        this.feature = feature;
    }
}

// Both keys use the index returned by resolve, including specialized links.
export class Dependency implements ImplicitlyCopyable {
    readonly user: uint32;
    readonly needs: uint32;
    constructor(user: uint32, needs: uint32) { this.user = user; this.needs = needs; }
}

export class Resources implements ImplicitlyCopyable {
    readonly key: uint32;
    readonly enable: string;
    readonly sharedBytes: uint32;
    readonly alignment: uint32;
    constructor(key: uint32, enable: string, sharedBytes: uint32, alignment: uint32) {
        this.key = key;
        this.enable = enable;
        this.sharedBytes = sharedBytes;
        this.alignment = alignment;
    }
}

export class Native implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly name: string;
    readonly size: uint32;
    readonly alignment: uint32;
    readonly decoder: string;
    constructor(type: TypeId, name: string, size: uint32, alignment: uint32, decoder: string) {
        this.type = type;
        this.name = name;
        this.size = size;
        this.alignment = alignment;
        this.decoder = decoder;
    }
}

export class Invalid implements ImplicitlyCopyable {
    readonly offset: uint32;
    readonly message: string;
    constructor(offset: uint32, message: string) { this.offset = offset; this.message = message; }
}

// Offline validator for the profile's shader dialect. Offsets are UTF-8 bytes.
export interface Validator {
    validate(this: mut<this>, source: string, requirements: List<string>): Invalid | null;
}

// A specialized native definition may call the selected deviceN helpers directly.
// Its identity includes the closed caller and the operation (shared sites and callbacks).
export class Resolved implements ImplicitlyCopyable {
    readonly instance: uint32;
    readonly operation: uint32;
    readonly link: Link;
    constructor(instance: uint32, operation: uint32, link: Link) {
        this.instance = instance;
        this.operation = operation;
        this.link = link;
    }
}

export class Profile {
    resolved: List<Resolved>;
    maximumBindings: uint32;
    maximumStorage: uint32;
    maximumShared: uint32;
    dependencies: List<Dependency>;
    resources: List<Resources>;
    links: List<Link>;
    native: List<Native>;
    bindings: List<Binding>;
    excluded: List<string>;
    prelude: string;
    budget: uint32;
    group: uint32;
    first: uint32;
    constructor(budget: uint32, group: uint32, first: uint32) {
        this.maximumBindings = 0xffff_ffff;
        this.maximumStorage = 0xffff_ffff;
        this.maximumShared = 0xffff_ffff;
        this.dependencies = createList<Dependency>();
        this.resources = createList<Resources>();
        this.resolved = createList<Resolved>();
        this.links = createList<Link>();
        this.native = createList<Native>();
        this.bindings = createList<Binding>();
        this.excluded = createList<string>();
        this.prelude = "";
        this.budget = budget;
        this.group = group;
        this.first = first;
    }
    supports(name: string): boolean {
        if (name === "float64" || name === "bfloat16" || name === "atomic64") return false;
        for (let i: uint32 = 0; i < rowCount(this.excluded); i += 1) {
            if (rowAt(this.excluded, i) === name) return false;
        }
        return true;
    }
    find(type: TypeId): Native | null {
        for (let i: uint32 = 0; i < rowCount(this.native); i += 1) {
            const item = rowAt(this.native, i);
            if (item.type.same(type)) return item;
        }
        return null;
    }
    resolve(instance: uint32, operation: uint32, external: uint32): uint32 | null {
        let result: uint32 | null = null;
        for (let i: uint32 = 0; i < rowCount(this.resolved); i += 1) {
            const item = rowAt(this.resolved, i);
            if (item.instance !== instance || item.operation !== operation) continue;
            if (result !== null || item.link.external !== external) return null;
            result = rowCount(this.links) + i;
        }
        if (result !== null) return result;
        for (let i: uint32 = 0; i < rowCount(this.links); i += 1) {
            if (rowAt(this.links, i).external !== external) continue;
            if (result !== null) return null;
            result = i;
        }
        return result;
    }

    definition(index: uint32): Link {
        const count = rowCount(this.links);
        return index < count ? rowAt(this.links, index) : rowAt(this.resolved, index - count).link;
    }
}
