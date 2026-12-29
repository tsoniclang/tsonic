import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Block } from "./block.js";
import type { Run } from "./run.js";
import type { Outcome, Parameter } from "./type.js";

// A comment attached to an input, a field or the source site of a record alias.
export class Deprecation implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly subject: string;
    readonly message: string;

    constructor(position: uint32, subject: string, message: string) {
        this.position = position;
        this.subject = subject;
        this.message = message;
    }
}

export class RoutineLabels implements ImplicitlyCopyable {
    readonly symbol: string | null;
    readonly message: string | null;
    readonly notes: Run<Deprecation>;

    constructor(symbol: string | null, message: string | null, notes: Run<Deprecation>) {
        this.symbol = symbol;
        this.message = message;
        this.notes = notes;
    }
}

export class Routine implements ImplicitlyCopyable {
    // One type parameter constrained by the signature of the item consumer.
    generic: Parameter | null;
    readonly parameters: Run<Parameter>;
    readonly outcome: Outcome;
    readonly body: Block;
    // `@always_inline`: Mojo writes the body in place of each call.
    readonly inlined: boolean;
    readonly labels: RoutineLabels | null;

    constructor(
        parameters: Run<Parameter>,
        outcome: Outcome,
        body: Block,
        inlined: boolean,
        labels: RoutineLabels | null,
    ) {
        this.generic = null;
        this.labels = labels;
        this.parameters = parameters;
        this.outcome = outcome;
        this.body = body;
        this.inlined = inlined;
    }
}
