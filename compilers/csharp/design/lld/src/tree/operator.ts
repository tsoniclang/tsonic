import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "@platform/core";

export class NumericMethod implements ImplicitlyCopyable {
    readonly name: string;

    constructor(name: string) {
        design();
    }
}

export class MachineMethod implements ImplicitlyCopyable {
    readonly owner: string;
    readonly name: string;

    constructor(owner: string, name: string) {
        design();
    }
}

export class IndexedMethod implements ImplicitlyCopyable {
    readonly name: string;
    readonly clone: uint32 | null;

    constructor(name: string, clone: uint32 | null) {
        design();
    }
}
