import { design } from "../design.js";
import type { Type } from "./type.js";

export class ChoiceInput {
    readonly name: string;
    readonly mode: string;

    constructor(name: string, mode: string) {
        design();
    }
}

export class Choice {
    readonly name: string;
    readonly result: Type;
    readonly inputs: ChoiceInput[];
    sample: uint32 | null;
    receiver: string;

    constructor(name: string, result: Type, inputs: owned<ChoiceInput[]>) {
        design();
    }
}

export class ChoiceTarget {
    readonly choice: uint32;
    readonly method: uint32 | null;

    constructor(choice: uint32, method: uint32 | null) {
        design();
    }
}

export class ItemPolicy {
    readonly name: string;
    readonly type: Type;
    readonly storage: string;
    equal: boolean;
    called: boolean;
    targets: ChoiceTarget[];

    constructor(name: string, type: Type, storage: string) {
        design();
    }
}

export class HookPolicy {
    readonly name: string;
    readonly type: Type;
    readonly method: uint32 | null;
    readonly executor: string;

    constructor(name: string, type: Type, method: uint32 | null, executor: string) {
        design();
    }
}
