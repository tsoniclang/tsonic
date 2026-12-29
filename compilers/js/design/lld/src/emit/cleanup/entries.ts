/** [lld] Select native protected regions by their supplied entries. For shared work emit one lexical copy per distinct native context. */
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Cleanup } from "@program/targets/control/cleanup";
import type { Block } from "../../tree/block.js";
import type { Departure, EntryKey } from "@program/targets/control/events";

/** [lld] Call body.cleanup(retained()) once. Preserve null regions, nonempty scope entries, local installations and all successors. */
export function projectCleanup(body: SelectedBody): Cleanup {
    design();
}

/** [lld] Sample guards before transfer and entry changes. Apply each change once. Dispatch NoWork, OrderedStart or StepRef directly. Continue with success or the specified failure replacement, including a local store named by EntryKey with its prepared installation. */
export function enterCleanup(
    frame: mut<Frame>,
    source: Source,
    start: Departure | EntryKey,
    installation: Block | null,
): void {
    design();
}

/** [lld] Emit a handler only when failure has native work before propagation. Native throw already preserves the original error across a silent chain. */
export function protectedWork(
    frame: mut<Frame>,
    source: Source,
    body: Block,
    failure: Departure,
    install: Block | null,
): void {
    design();
}
