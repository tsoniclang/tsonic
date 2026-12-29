import type { ImplicitlyCopyable } from "@platform/core";

// Distinct from C# operators because these forms require explicit width and failure behavior.
export class NumericMethod implements ImplicitlyCopyable {
    readonly name: string;

    constructor(name: string) {
        this.name = name;
    }
}
