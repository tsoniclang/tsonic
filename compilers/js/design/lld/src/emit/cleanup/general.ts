/** [lld] Render a supplied local or conditional cleanup plan as native blocks. Never run the verifier graph in the output. */
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Block } from "../../tree/block.js";
import type { Entry, StepRef } from "@program/targets/control/cleanup";

/** [lld] Emit the addressed steps with guard branches and explicit success and residual failure paths. Write the one supplied installation block for Install, including its residual entry. Share each lexical continuation by its supplied identity. */
/** [lld] At Install include the prepared writes in the current branch. Assignment needs no additional scope. */
export function writeGeneral(
    frame: mut<Frame>,
    source: Source,
    entry: Entry,
    start: StepRef,
    installation: Block | null,
): void {
    design();
}
