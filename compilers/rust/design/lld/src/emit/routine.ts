/** [lld]
 * Owns: Rust signatures, execution form and completion of one native item.
 * Excludes: Converting a producer to a second entry by inspecting consumers.
 */

import type { Source } from "./frame/source.js";
import { design } from "../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { Domain, SelectedBody } from "@program/targets/control/bodies";
import type { Link } from "./frame/link.js";
import type { Frame } from "./frame/frame.js";
import type { Refusal } from "@program/targets/refusal";
import type { Routine, Effects } from "../tree/routine.js";
import type { Block } from "../tree/block.js";

/** [lld] Use layout.selection and the associated instance owner for the impl lifetime, call writeBody once and attach the result to its module. Propagate the first refusal before output. */
export function routine(link: mut<Link>, number: uint32, domain: Domain): Refusal | null {
    design();
}

/** [lld] SequenceBody and AsyncSequence require a resumable producer. A Task requires a pinned activation exactly when canSuspend. Ordinary and ConstructorBody never do. */
export function needsFrame(body: SelectedBody): boolean {
    design();
}

/** [lld] Bind the selected implicit and authored parameters, result and failure type and put the completed block in its lexical, ready or pinned Rust form. */
export function sealRoutine(frame: mut<Frame>, page: Source, block: Block, effects: Effects): Routine | Refusal {
    design();
}
