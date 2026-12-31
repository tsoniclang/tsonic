import type { Id } from "@base/identity/id";
import type { Type } from "./type.js";
import { Run } from "./run.js";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";

// Ownership depends on wanted, never on the spelling chosen for a save.
export class Binding implements ImplicitlyCopyable {
    readonly wanted: string | null;
    constraint: Id<Type> | null;
    fixed: boolean;
    suggestion: string;
    firstSuffix: uint32;
    alternatives: Run<string>;

    // Mojo disallows backticks in a capture list.
    capture: boolean;

    constructor(wanted: string | null) {
        this.wanted = wanted;
        this.constraint = null;
        this.fixed = false;
        this.suggestion = wanted === null ? "value" : wanted;
        this.firstSuffix = 1;
        this.alternatives = new Run<string>(0, 0);
        this.capture = false;
    }
}

export function definition(name: string): Binding {
    let binding = new Binding(name);
    binding.fixed = true;
    return binding;
}

export function temporary(suggestion: string, firstSuffix: uint32): Binding {
    let binding = new Binding(null);
    binding.suggestion = suggestion;
    binding.firstSuffix = firstSuffix;
    return binding;
}
