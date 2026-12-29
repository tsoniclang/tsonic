import type { ImplicitlyCopyable } from "@platform/core";

// Distinct from C# operators because these forms require explicit width and failure behavior.
export class NumericMethod implements ImplicitlyCopyable {
    readonly name: string;

    constructor(name: string) {
        this.name = name;
    }
}

// A closed instruction in the generated assembly. Each operand is evaluated
// before this instruction. The printer supplies only CLR spelling.
export class MachineMethod implements ImplicitlyCopyable {
    readonly owner: string;
    readonly name: string;

    constructor(owner: string, name: string) {
        this.owner = owner;
        this.name = name;
    }
}

export class IndexedMethod implements ImplicitlyCopyable {
    readonly name: string;
    readonly clone: uint32 | null;

    constructor(name: string, clone: uint32 | null) {
        this.name = name;
        this.clone = clone;
    }
}
