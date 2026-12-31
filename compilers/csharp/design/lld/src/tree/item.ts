import { design } from "../../design.js";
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

/** [lld] One authored line without delimiters. Only the writer selects the C# prefix. */
export class Remark {
    readonly doc: boolean;
    readonly text: string;
    constructor(doc: boolean, text: string) {
        design();
    }
}

/** [lld] Attach leading and trailing lines to the first and last emitted nodes at the selected site. */
export class Notes {
    blankBefore: boolean;
    before: Remark[];
    after: Remark[];
    constructor() {
        design();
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
    /** [lld] All mapped arms allow public by-value extraction. */
    unionPattern: boolean;

    constructor(type: Type) {
        design();
    }
}

export function reserveStorage(taken: mut<Set<string>>): void {
    design();
}

export function distinct(stem: string, taken: mut<Set<string>>): string {
    design();
}

/** [lld] Reserve the unsuffixed name if requested and free. Otherwise begin at the requested suffix, skipping every reserved sibling. Build numbered candidates from the identifier without its verbatim marker. A numbered identifier is never a keyword. Share this operation with distinct. */
export function available(stem: string, start: uint32, taken: mut<Set<string>>): string {
    design();
}

/** [lld] CLR fields required by native ref, nested mutation or disposal expressions. Combine per-routine records before assigning properties. */
export class NativeFields {
    private fields: Map<uint32, Set<uint32>>;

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

/** [lld] Return the C# identifier without a leading verbatim marker for declaration and lookup comparisons. */
export function identifierKey(name: string): string {
    design();
}
