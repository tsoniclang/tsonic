// The function of Mojo behind each id, and what a call of it needs.
// Not here: which functions are used (`command/links`), the text of the call (`src/emit/library`).
// Design: LLD 06 section 7.

import { DocFunction } from "./document";

export class CallbackLink {
    readonly input: uint32;
    readonly module: string;
    readonly trait: string;

    constructor(input: uint32, module: string, trait: string) {
        this.input = input;
        this.module = module;
        this.trait = trait;
    }
}

// A bound at the first occurrence of a native parameter within an input or result.
export class Requirement {
    readonly input: uint32;
    readonly path: uint32[];
    readonly bound: string;
    readonly explicit: uint32 | null;

    constructor(input: uint32, path: owned<uint32[]>, bound: string, explicit: uint32 | null) {
        this.explicit = explicit;
        this.input = input;
        this.path = move(path);
        this.bound = bound;
    }
}

export class NativeLink {
    readonly position: uint32;
    readonly signature: string;
    binding: string | null;
    required: Requirement[];
    boundary: string;
    callbacks: CallbackLink[];
    readonly id: string;
    // The module that defines it, for example `std.math.math`.
    readonly module: string;
    // The struct of a method and of a constructor. Empty for a function of the module.
    readonly owner: string;
    readonly name: string;
    // One conversion for each input, and the last one for the result. An empty text is none.
    conversions: string[];
    readonly raises: boolean;
    constructor(id: string, module: string, owner: string, row: DocFunction) {
        this.position = row.position;
        this.signature = row.signature;
        this.binding = null;
        this.boundary = "";
        this.callbacks = [];
        this.required = [];
        this.id = id;
        this.module = module;
        this.owner = owner;
        this.name = row.name;
        this.conversions = [];
        this.raises = row.raises;
    }
}

export class HandleLink implements Copy {
    readonly id: string;
    readonly module: string;
    readonly name: string;
    phantom: boolean;
    binding: string | null;

    constructor(module: string, name: string, id: string | null) {
        this.binding = null;
        this.phantom = false;
        this.id = id ?? `${module}#type#${name}`;
        this.module = module;
        this.name = name;
    }
}
