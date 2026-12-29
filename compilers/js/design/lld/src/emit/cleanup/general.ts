import type { Action } from "@program/targets/control/cleanup";
import type { Departure, EntryKey } from "@program/targets/control/events";
/** [lld] Render a supplied local or conditional cleanup plan as native blocks. Never run the verifier graph in the output. */
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Block } from "../../tree/block.js";
import type { Entry, StepRef } from "@program/targets/control/cleanup";

/** [lld] Emit the addressed steps with guard branches and explicit success and residual failure paths. Use the prepared assignment at Install including its residual entry. At EndRange execute the prepared native operation once under the selected action failure. Share each lexical continuation by its supplied identity. */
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

/** [lld] Keep the failure explicit if it selects a finalizer row. Resolve the failed action through Cleanup.first. Use a native finally when both successors of a fallible end immediately install the same entry and failure has no other work outside active finalizers. */
function installOnBoth(frame: Frame, source: Source, step: Action, failure: Departure, owner: EntryKey): boolean {
    design();
}
