/** [lld]
 * Responsibility: Run the factory of a slash literal and turn its answer into a constant or a finding at the exact
 *   character
 */

import { design } from "../../design.js";
import type { ConstantId } from "../../core/storage/constant.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Machine } from "../../evaluate/state/machine.js";
import { Produced } from "../../evaluate/state/outcome.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Types } from "../../types/formation/formation.js";

export function projectSlash(
    bindings: Bindings,
    site: NodeId,
    machine: Machine,
    types: Types,
    result: Produced,
): Produced | Finding {
    design();
}

export class SlashPool {
    constructor() {
        design();
    }

    share(this: mut<SlashPool>, bindings: Bindings, site: NodeId, value: ConstantId): ConstantId {
        design();
    }
}
