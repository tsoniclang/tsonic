import { design } from "../../../design.js";
import { type Shapes } from "../../layout/size.js";
import type { Releasing } from "@program/targets/releasing";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { Reference } from "../../tree/expression.js";
import type { Routine } from "../../tree/routine.js";

export class Steps {
    readonly shapes: borrow<Shapes, shapes>;
    readonly program: borrow<Program, shapes>;
    readonly releasing: borrow<Releasing, releasing>;
    constructor(shapes: Shapes, releasing: Releasing) {
        design();
    }
}

export function plainWrapper(shapes: Shapes, type: TypeId): boolean {
    design();
}

export function stepRelease(
    steps: Steps,
    type: TypeId,
    place: Reference,
    routine: mut<Routine>,
    group: uint32 | null,
): void {
    design();
}

export function expand(steps: Steps, type: TypeId, place: Reference, routine: mut<Routine>): void {
    design();
}
