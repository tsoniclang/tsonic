/** [lld]
 * Owns: Installation into one typed receiver in selected order.
 * Excludes: Choosing the acquired prefix or pairing a store with a nearby build.
 */

import type { Reading } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { ExpressionRef } from "@core/bodies/structure";
import type { Construct } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";

/** [lld] Write the value of a list, an array or a record. A part that never has a value stops the construction after its effects and its failed edge, without an installation and without sealing the receiver. A nonempty fixed array whose receiver never has a partially live prefix is one native literal of its evaluated elements, with no default value of the element. A receiver that can have such a prefix stays addressable during the construction. Each part is installed at its selected position and phase, and its duty is published only when the field has been acquired. A saved element of a union is packaged once, from its delivered type. A list that may extend the place of its store takes the forms of growth.ts.
 *
 * A single spread uses the native extending operation: List.extend for the view of a whole list, appendcopied for other read views, appendarray or appendlist for consumed owners. Event.giveTo alone never grants a move.
 *
 * A field group binds its spread value before its initializers are visited in order. An owned source is taken apart by `ownedParts` and `leaveParts`. An installed part is read from its saved binding, never taken twice from the original object. */
export function writeConstruct(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Construct<Use>,
): ExpressionId | null {
    design();
}
