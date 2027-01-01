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
    storageHome: uint32 | null;
    storageName: string;
    storedFields: Map<uint32, string>;
    familyHome: uint32 | null;
    definition: string;
    constraints: string;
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
    namedArms: Set<uint32>;
    unionPattern: boolean;

    constructor(type: Type) {
        this.storageHome = null;
        this.storageName = "";
        this.storedFields = new Map<uint32, string>();
        this.familyHome = null;
        this.definition = type.keyword;
        this.constraints = "";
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
        this.namedArms = new Set<uint32>();
        this.unionPattern = false;
    }
}

export function reserveStorage(taken: mut<Set<string>>, suffix: string): void {
    taken.insert("Copy" + suffix);
    taken.insert("Take" + suffix);
    taken.insert("End" + suffix);
}

export function distinct(stem: string, taken: mut<Set<string>>): string {
    if (taken.insert(stem)) {
        return stem;
    }
    for (let n: uint32 = 2; ; n += 1) {
        const next = suffixed(stem, n);
        if (taken.insert(next)) {
            return next;
        }
    }
}

export function suffixed(stem: string, index: uint32): string {
    return numberedName(identifierKey(stem), index);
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

export function initial(text: string, upper: boolean): string {
    for (const symbol of text) {
        const code = symbol.code;
        if (upper && code >= 97 && code <= 122) {
            return (fromCode(code - 32) ?? "") + text.slice(text.next(text.start()) ?? text.end(), text.end());
        }
        if (!upper && code >= 65 && code <= 90) {
            return (fromCode(code + 32) ?? "") + text.slice(text.next(text.start()) ?? text.end(), text.end());
        }
        break;
    }
    return text;
}

export function identifierKey(name: string): string {
    if (name.startsWith("@")) {
        return name.slice(name.next(name.start()) ?? name.end(), name.end());
    }
    return name;
}
