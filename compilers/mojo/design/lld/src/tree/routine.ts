import { design } from "../../design.js";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Block } from "./block.js";
import type { Run } from "./run.js";
import type { Outcome, Parameter } from "./type.js";

export class Deprecation implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly subject: string;
    readonly message: string;

    constructor(position: uint32, subject: string, message: string) {
        design();
    }
}

export class RoutineLabels implements ImplicitlyCopyable {
    readonly symbol: string | null;
    readonly message: string | null;
    readonly notes: Run<Deprecation>;

    constructor(symbol: string | null, message: string | null, notes: Run<Deprecation>) {
        design();
    }
}

export class Routine implements ImplicitlyCopyable {
    generic: Parameter | null;
    readonly parameters: Run<Parameter>;
    readonly outcome: Outcome;
    readonly body: Block;
    readonly inlined: boolean;
    readonly labels: RoutineLabels | null;

    constructor(
        parameters: Run<Parameter>,
        outcome: Outcome,
        body: Block,
        inlined: boolean,
        labels: RoutineLabels | null,
    ) {
        design();
    }
}
