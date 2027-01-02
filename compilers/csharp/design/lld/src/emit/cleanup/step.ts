import { design } from "../../design.js";
import { type Shapes } from "../../layout/size.js";
import type { Releasing } from "@program/targets/releasing";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { Reference } from "../../tree/expression.js";
import type { Routine } from "../../tree/routine.js";

export function location(source: Reference): Reference {
    design();
}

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

/** [lld] Schedule one typed receiver in its recursive release group, or call a nonrecursive end directly. An inline UnsafeCell in the group contributes only its Value place. Schedule its element in the same walk so the push clears that field before running the child. No wrapper action or nested driver is needed. */
export function stepRelease(
    steps: EndStack,
    type: TypeId,
    place: Reference,
    routine: mut<Routine>,
    group: uint32 | null,
): void {
    design();
}

/** [lld] Expand the selected work for this receiver, in order. Use the selected hook formal and the normal input layout rule to record whether a mutable receiver needs a stored loan. Only a nonrecursive whole-value policy guarantees a final clear. In that case omit the trailing physical walk of a covered record. */
export function expand(steps: EndStack, type: TypeId, place: Reference, routine: mut<Routine>, clears: boolean): void {
    design();
}

/** [lld] A cleared inline record has no further release once every owned field requiring storage work has a selected end. Exclude identity objects, separately backed values and nonrecords. */
function covered(steps: EndStack, type: TypeId): boolean {
    design();
}
