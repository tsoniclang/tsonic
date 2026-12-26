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
    validate(this: mut<this>, source: string): Invalid | null;
}

export class Profile {
    links: List<Link>;
    native: List<Native>;
    bindings: List<Binding>;
    excluded: List<string>;
    prelude: string;
    exactFloat: boolean;
    budget: uint32;
    group: uint32;
    first: uint32;
    constructor(budget: uint32, group: uint32, first: uint32) {
        this.links = createList<Link>();
        this.native = createList<Native>();
        this.bindings = createList<Binding>();
        this.excluded = createList<string>();
        this.prelude = "";
        this.exactFloat = false;
        this.budget = budget;
        this.group = group;
        this.first = first;
    }
    supports(name: string): boolean {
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
    link(external: uint32): Link | null {
        let result: Link | null = null;
        for (let i: uint32 = 0; i < rowCount(this.links); i += 1) {
            const item = rowAt(this.links, i);
            if (item.external !== external) continue;
            if (result !== null) return null;
            result = item;
        }
        return result;
    }
}
