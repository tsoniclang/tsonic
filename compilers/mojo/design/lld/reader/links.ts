import { design } from "../design.js";

import { DocFunction } from "./document";

export class CallbackLink {
    readonly input: uint32;
    readonly module: string;
    readonly trait: string;

    constructor(input: uint32, module: string, trait: string) {
        design();
    }
}

export class Requirement {
    readonly input: uint32;
    readonly path: uint32[];
    readonly bound: string;
    readonly explicit: uint32 | null;

    constructor(input: uint32, path: owned<uint32[]>, bound: string, explicit: uint32 | null) {
        design();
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
    readonly module: string;
    readonly owner: string;
    readonly name: string;
    conversions: string[];
    readonly raises: boolean;
    constructor(id: string, module: string, owner: string, row: DocFunction) {
        design();
    }
}

export class HandleLink implements Copy {
    readonly id: string;
    readonly module: string;
    readonly name: string;
    phantom: boolean;
    binding: string | null;

    constructor(module: string, name: string, id: string | null) {
        design();
    }
}
