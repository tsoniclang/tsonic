import type { ExpressionId } from "../frame/expression.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Block } from "../../tree/block.js";
import type { Store, Update } from "@core/bodies/statements";
import type { Use } from "@program/targets/control/events";
import type { Point } from "@core/bodies/structure";
import type { Address, Stored } from "../frame/address.js";

/** [lld] Recognize an immediate first read of the saved text in a compound store. Keep all later operand work under the usual interpolation ordering. */
export function directPrevious(frame: Frame, source: Source, node: Store<Use>): boolean {
    design();
}

/** [lld] Write a replacement without losing the selected location or duplicating its installation. */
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

/** [lld] At installation only, grow a present prefix by the prepared suffix. Otherwise deliver that arm's complete value. */
function installedValue(frame: mut<Frame>, source: Source, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] A store that declares Frame.unset marks the local with Tree.declareOnce. Build the single native block for the prepared value, optional key and projected installation completion. Only replace or the designated Install emits it. */
export function install(frame: mut<Frame>, source: Source, destination: Address, value: Stored, at: Point): Block {
    design();
}
