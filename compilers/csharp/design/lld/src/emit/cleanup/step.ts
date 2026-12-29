import { design } from "../../../design.js";
import { type Shapes } from "../../layout/size.js";
import type { Releasing } from "@program/targets/releasing";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { Reference } from "../../tree/expression.js";
import type { Routine } from "../../tree/routine.js";

/** [lld] Context for the iterative stack of recursive physical end policies. The shared Releasing object supplies the selected group. */
export class EndStack {
    readonly shapes: borrow<Shapes, shapes>;
    readonly program: borrow<Program, shapes>;
    readonly releasing: borrow<Releasing, releasing>;
    constructor(shapes: Shapes, releasing: Releasing) {
        design();
    }
}

/** [lld] Identify transparent CLR storage without a separate native duty. */
export function plainWrapper(shapes: Shapes, type: TypeId): boolean {
    design();
}

/** [lld] Schedule one typed receiver in its recursive release group, or call a nonrecursive end directly. */
export function stepRelease(
    steps: EndStack,
    type: TypeId,
    place: Reference,
    routine: mut<Routine>,
    group: uint32 | null,
): void {
    design();
}

/** [lld] Write one physical release policy for the selected type and current receiver. */
export function expand(steps: EndStack, type: TypeId, place: Reference, routine: mut<Routine>): void {
    design();
}
