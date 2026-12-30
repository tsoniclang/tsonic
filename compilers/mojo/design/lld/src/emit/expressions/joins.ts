/** [lld]
 * Owns: The variable of a choice, its common mode and the value of each arm.
 * Excludes: The test of a choice and the order of its events.
 */

import { design } from "../../../design.js";
import type { ExpressionRef } from "@core/bodies/structure";
import type { mut } from "@platform/core";
import type { Use } from "@program/targets/control/events";
import type { PassingMode } from "@types/rows/type-rows";
import type { Block } from "../../tree/block.js";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Reading } from "../frame/source.js";

/** [lld] The mode that both arms can give. A place that can change and one that is only read join as a read. */
export function joinAccess(yes: Use, no: Use): PassingMode {
    design();
}

/** [lld] Declare the variable of the choice in the type of the whole expression and the common mode. A choice without a value has none. */
export function joinPlace(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    access: PassingMode,
): ExpressionId | null {
    design();
}

/** [lld] The variable of one choice, its expression and the common mode of its arms. */
export class Join {
    readonly target: ExpressionId | null;
    readonly expression: ExpressionRef;
    readonly access: PassingMode;
    constructor(target: ExpressionId | null, expression: ExpressionRef, access: PassingMode) {
        design();
    }
}

/** [lld] The arm without a value. Mojo asks for the end of the empty optional. */
export function afterEmpty(frame: mut<Frame>, value: ExpressionId, body: Block): Block {
    design();
}

/** [lld] Convert the value of one arm from its delivered type to the type of the whole expression and assign it to the variable. */
export function joined(reading: Reading, frame: mut<Frame>, join: Join, use: Use, value: ExpressionId): void {
    design();
}
