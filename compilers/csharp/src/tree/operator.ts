import type { ImplicitlyCopyable } from "@platform/core";

// Distinct from C# operators because these forms require explicit width and failure behavior.
export class NumericMethod implements ImplicitlyCopyable {
    readonly name: string;
    readonly exact: boolean;

    constructor(name: string, exact: boolean) {
        this.name = name;
        this.exact = exact;
    }
}
