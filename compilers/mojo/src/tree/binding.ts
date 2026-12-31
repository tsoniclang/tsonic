import type { ImplicitlyCopyable, uint32 } from "@platform/core";

// Ownership depends on wanted, never on the spelling chosen for a save.
export class Binding implements ImplicitlyCopyable {
    readonly wanted: string | null;
    suggestion: string;
    firstSuffix: uint32;

    // Mojo disallows backticks in a capture list.
    capture: boolean;

    constructor(wanted: string | null) {
        this.wanted = wanted;
        this.suggestion = wanted === null ? "value" : wanted;
        this.firstSuffix = 1;
        this.capture = false;
    }
}

export function temporary(suggestion: string, firstSuffix: uint32): Binding {
    let binding = new Binding(null);
    binding.suggestion = suggestion;
    binding.firstSuffix = firstSuffix;
    return binding;
}
