import { design } from "../design.js";
import { Notes } from "./notes.js";
import { type Routine } from "./routine.js";
import type { Attribute } from "./attribute.js";
import type { Type } from "./type.js";

export class Placement {
    readonly size: uint32;
    readonly alignment: uint32;
    order: uint32[];
    offsets: uint32[];
    anchor: string;
    constructor(size: uint32, alignment: uint32) {
        design();
    }
}

export class Struct {
    home: uint32 | null;
    stem: string;
    parameters: string[];
    constraints: string;
    handle: Type | null;
    end: Routine | null;
    notes: Notes;
    fieldNotes: Map<uint32, Notes>;
    placement: Placement | null;
    constructs: boolean;
    ended: Set<uint32>;
    readonly type: Type;
    attributes: Attribute[];
    properties: Set<uint32>;
    alignment: uint32;
    fieldsOnly: Set<uint32>;
    definition(): string {
        design();
    }
    id: uint32;
    names: string[];
    fields: Type[];
    tags: uint32[];
    /** [lld] Arms whose source interface or shared native spelling requires a distinct factory. */
    namedArms: Set<uint32>;
    /** [lld] All mapped arms allow public by-value extraction. */
    unionPattern: boolean;

    constructor(type: Type) {
        design();
    }
}

export function reserveStorage(taken: mut<Set<string>>, suffix: string): void {
    design();
}

export function distinct(stem: string, taken: mut<Set<string>>): string {
    design();
}

/** [lld] Generate one numbered native candidate for both global and local scopes. A numbered name never needs a verbatim marker. The caller owns the declaration space and does the collision check. */
export function suffixed(stem: string, index: uint32): string {
    design();
}

/** [lld] CLR fields required by native ref, nested mutation or disposal expressions. Combine per-routine records before assigning properties. */
export class NativeFields {
    constructor() {
        design();
    }

    /** [lld] Record a physical field requirement while writing a native location. */
    requireField(this: mut<NativeFields>, type: uint32, field: uint32): void {
        design();
    }

    /** [lld] A property returning a copy cannot represent this field. */
    needsAddress(type: uint32, field: uint32): boolean {
        design();
    }
}

/** [lld] Use a consistent initial capital for a type and an initial lowercase letter for a payload field. Keep the rest of a source identifier intact. */
export function initial(text: string, upper: boolean): string {
    design();
}

/** [lld] Return the C# identifier without a leading verbatim marker for declaration and lookup comparisons. */
export function identifierKey(name: string): string {
    design();
}
