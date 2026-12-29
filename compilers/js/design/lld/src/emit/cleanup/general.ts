import type { Action } from "@program/targets/control/cleanup";
import type { Departure, EntryKey } from "@program/targets/control/events";
import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] Keep the failure explicit if it selects a finalizer row. Resolve the failed action through Cleanup.first. Use a native finally when both successors of a fallible end immediately install the same entry and failure has no other work outside active finalizers. */
export function installOnBoth(
    frame: Frame,
    source: Source,
    step: Action,
    failure: Departure,
    owner: EntryKey,
): boolean {
    design();
}
