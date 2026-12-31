import { numberedName } from "@base/text/digits";
import type { Attribute } from "./attribute.js";
import type { Type } from "./type.js";

// Indexed in written order. All operations on the body retain logical indices.
export class Placement {
    readonly size: uint32;
    readonly alignment: uint32;
    order: uint32[];
    offsets: uint32[];
    anchor: string;
    constructor(size: uint32, alignment: uint32) {
        this.size = size;
        this.alignment = alignment;
        this.order = [];
        this.offsets = [];
        this.anchor = "";
    }
}

export class Remark {
    readonly doc: boolean;
    readonly text: string;
    constructor(doc: boolean, text: string) {
        this.doc = doc;
        this.text = text;
    }
}

export class Notes {
    blankBefore: boolean;
    before: Remark[];
    after: Remark[];
    constructor() {
        this.blankBefore = false;
        this.before = [];
        this.after = [];
    }
}

export class Struct {
    definition: string;
    duplicate: boolean;
    notes: Notes;
    fieldNotes: Map<uint32, Notes>;
    placement: Placement | null;
    readonly type: Type;
    attributes: Attribute[];
    properties: Set<uint32>;
    alignment: uint32;
    fieldsOnly: Set<uint32>;
    id: uint32;
    names: string[];
    fields: Type[];
    tags: uint32[];
    unionPattern: boolean;

    constructor(type: Type) {
        this.definition = type.keyword;
        this.duplicate = false;
        this.type = type;
        this.placement = null;
        this.notes = new Notes();
        this.fieldNotes = new Map<uint32, Notes>();
        this.alignment = 1;
        this.attributes = [];
        this.fieldsOnly = new Set<uint32>();
        this.properties = new Set<uint32>();
        this.id = 0;
        this.names = [];
        this.fields = [];
        this.tags = [];
        this.unionPattern = false;
    }
}

export function reserveStorage(taken: mut<Set<string>>): void {
    taken.insert("Copy");
    taken.insert("Take");
    taken.insert("End");
}

export function distinct(stem: string, taken: mut<Set<string>>): string {
    return available(stem, 0, taken);
}

export function available(stem: string, start: uint32, taken: mut<Set<string>>): string {
    if (start === 0 && taken.insert(stem)) {
        return stem;
    }
    const key = identifierKey(stem);
    for (let n: uint32 = start === 0 ? 2 : start; ; n += 1) {
        const next = numberedName(key, n);
        if (taken.insert(next)) {
            return next;
        }
    }
}

export class NativeFields {
    private fields: Map<uint32, Set<uint32>>;

    constructor() {
        this.fields = new Map<uint32, Set<uint32>>();
    }

    requireField(this: mut<NativeFields>, type: uint32, field: uint32): void {
        if (!this.fields.containsKey(type)) {
            this.fields.set(type, new Set<uint32>());
        }
        this.fields[type].insert(field);
    }

    needsAddress(type: uint32, field: uint32): boolean {
        const keys = this.fields.get(type);
        return keys !== null && keys.contains(field);
    }
}

export function identifierKey(name: string): string {
    if (name.startsWith("@")) {
        return name.slice(name.start().next() ?? name.end(), name.end());
    }
    return name;
}
