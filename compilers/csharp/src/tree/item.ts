import { Notes } from "./notes.js";
import { type Routine } from "./routine.js";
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

// A type argument that gives several alternatives of the union: LostOrTorn in LostOrTornOrString.
export class UnionPart {
    readonly type: Type;
    // By alternative: its position in the union, and its number in the argument.
    fields: uint32[];
    tags: uint32[];
    readonly absent: boolean;
    // The argument is the whole union.
    readonly whole: boolean;

    constructor(type: Type, absent: boolean, whole: boolean) {
        this.type = type;
        this.fields = [];
        this.tags = [];
        this.absent = absent;
        this.whole = whole;
    }
}

// The union, its number for the alternative, and the position of this alternative in the struct of the declaration.
export class InsideArm {
    readonly type: Type;
    readonly tag: uint32;
    readonly field: uint32;

    constructor(type: Type, tag: uint32, field: uint32) {
        this.type = type;
        this.tag = tag;
        this.field = field;
    }
}

export class Struct {
    // The module of a generic declaration.
    home: uint32 | null;
    // The name without the parameters, which follow in their own text: Map, <K, V, KItems, VItems>.
    stem: string;
    parameters: string[];
    constraints: string;
    // The handle of the shared object whose fields a generic struct holds.
    handle: Type | null;
    // The method that makes its copies. Null for a copy field by field.
    clone: uint32 | null;
    // What the struct of a generic declaration does at its end.
    end: Routine | null;
    notes: Notes;
    fieldNotes: Map<uint32, Notes>;
    placement: Placement | null;
    // A class, whose fields get their values in its constructor.
    constructs: boolean;
    readonly type: Type;
    attributes: Attribute[];
    properties: Set<uint32>;
    alignment: uint32;
    fieldsOnly: Set<uint32>;
    // The name with the parameters: Map<K, V, KItems, VItems>.
    definition(): string {
        return this.parameters.len() === 0 ? this.stem : this.stem + "<" + this.parameters.join(", ") + ">";
    }
    id: uint32;
    names: string[];
    fields: Type[];
    tags: uint32[];
    namedArms: Set<uint32>;
    unionPattern: boolean;
    // A generic definition takes the struct as an argument and asks it for each alternative.
    answers: boolean;
    parts: UnionPart[];
    // The union is such an argument itself, and a loan can be asked for it. True if null is one of its alternatives.
    nested: boolean | null;
    // By alternative: the ones that an argument can make one type with it. In T | Bad the T can be a Bad.
    merges: Map<uint32, uint32[]>;
    // Arguments that are unions with such an alternative inside: Opt<Lost> as the T of Opt<T>.
    inside: InsideArm[];

    constructor(type: Type) {
        this.home = null;
        this.stem = type.keyword;
        this.parameters = [];
        this.constraints = "";
        this.end = null;
        this.clone = null;
        this.handle = null;
        this.type = type;
        this.placement = null;
        this.constructs = false;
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
        this.answers = false;
        this.parts = [];
        this.nested = null;
        this.merges = new Map<uint32, uint32[]>();
        this.inside = [];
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
