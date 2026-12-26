import type { ImplicitlyCopyable } from "@platform/core";

// The printer chooses the name. A temporary wants none.
export class Binding implements ImplicitlyCopyable {
    readonly wanted: string | null;

    readonly manual: boolean;

    constructor(wanted: string | null, manual: boolean) {
        this.wanted = wanted;
        this.manual = manual;
    }
}
