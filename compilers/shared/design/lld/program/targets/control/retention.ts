/** [lld] Read the selected task-root decision at the producing call. */
import { design } from "../../../design.js";
import type { Point } from "../../../core/bodies/structure.js";
import type { OperationId } from "../../../core/operations/operation.js";
import type { Observations } from "./observations.js";

/** [lld] Resolve exactly one call at this proof invoke point, including an indirect or provider call. */
export function producer(view: Observations, invoke: Point): OperationId {
    design();
}

/** [lld] Use selected demand at the producer. A direct await is not a separate root. */
export function retainsTask(view: Observations, invoke: Point): boolean {
    design();
}
