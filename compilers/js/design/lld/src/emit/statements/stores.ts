/** [lld] Write a replacement without losing the selected location or duplicating its installation. */
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Block } from "../../tree/block.js";
import type { Store, Update } from "@core/bodies/statements";
import type { EntryKey, Use } from "@program/targets/control/events";
import type { Point } from "@core/bodies/structure";
import type { InstallValue } from "@program/targets/control/cleanup";
import type { Address, Stored } from "../values/place.js";

/** [lld] Read Outcomes.replacement. Install directly with no plan or a sole unconditional Install for this entry with no samples, changes or successor work. Otherwise run that entry, including installation after a failed old end. Arrival cannot install again. */
export function replace(
    frame: mut<Frame>,
    source: Source,
    node: Store<Use> | Update<Use>,
    destination: Address,
    value: Stored,
): void {
    design();
}

/** [lld] Build the single native block for the prepared value, optional key and installation changes. Only replace or the designated Install emits it. */
export function install(
    frame: mut<Frame>,
    source: Source,
    destination: Address,
    value: Stored,
    action: Point | InstallValue,
): Block {
    design();
}

/** [lld] Allow the right value to remain inline only if nothing can intervene before installation. Inspect this entry and its first action, without tracing other statements. */
function direct(source: Source, key: EntryKey): boolean {
    design();
}
