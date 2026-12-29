import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Cleanup } from "@program/targets/control/cleanup";
import type { Departure, EntryKey } from "@program/targets/control/events";
import type { Homes } from "../frame/bindings.js";

/** [lld] Call body.cleanup once with the exact retained homes. Keep visible ends even when no native storage needs release. */
export function projectCleanup(body: SelectedBody, homes: Homes): Cleanup {
    design();
}

/** [lld] Resolve the projected entry, sample its guards, apply the selected entry changes once and choose NoWork, OrderedStart or StepRef. Preserve local installations. */
export function enterCleanup(
    frame: mut<Frame>,
    source: Source,
    start: Departure | EntryKey,
    installation: uint32 | null,
): void {
    design();
}
