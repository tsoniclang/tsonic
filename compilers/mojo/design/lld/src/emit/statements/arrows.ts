/** [lld]
 * Owns: The declaration of an arrow whose every use is a direct call.
 * Excludes: Arrows that become values of their function type.
 */

import { design } from "../../../design.js";
import { type mut, is } from "@platform/core";
import type { Declare } from "@core/bodies/statements";
import type { ClosureId } from "@core/storage/key";
import type { Use } from "@program/targets/control/events";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";

/** [lld] Declare an arrow whose every use is a direct call. It is its native function. With captures the variable holds the struct with them, without a block on the heap. Without captures nothing is declared. */
export function declareArrow(
    reading: Reading,
    frame: mut<Frame>,
    node: Declare<Use>,
    initial: Use,
    arrow: ClosureId,
): void {
    design();
}
