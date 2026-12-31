/** [lld]
 * Owns: Prove when a producer frame can use local storage and publish its ordered deliveries.
 * The containment graph includes each reached wait whose task expression
 * is a call to a known local task body. Use the checked child and call
 * target independently of immediate completion and placement, including
 * loops. Add each eligible stored producer as well. An edge for a direct
 * wait alone never admits a producer for local storage.
 * Excludes: Determining producer progress
 */

import { design } from "../../../design.js";
import { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { OperationId } from "../../../core/operations/operation.js";
import { type uint32 } from "../../../platform/core.js";
import type { BodyList } from "../../rows/body-list.js";
import type { Program } from "../../rows/program.js";

import type { Frame } from "../../../core/bodies/release.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { List } from "../../../platform/list.js";
import type { Delivery } from "./events.js";

/** [lld] Translate a verified frame's deliveries in their original order for resumption. */
export function frameDeliveries(code: Verified, frame: Frame): List<Delivery> {
    design();
}

export function nativeWalks(program: Program, bodies: BodyList, body: uint32): Uint32Vector {
    design();
}

export class Frames {
    constructor(program: Program, bodies: BodyList) {
        design();
    }

    inside(body: uint32, call: OperationId): boolean {
        design();
    }

    /** [lld]
     * Grant a reached synchronous producer request with no suspension in
     * its round. A round that can only yield also qualifies in a running
     * producer. A wait in any nested block rules it out in both forms.
     * Frame placement grants no shortcut around item delivery or an offer.
     */
    walk(body: uint32, loop: OperationId, running: boolean): boolean {
        design();
    }

    traversal(body: uint32, call: OperationId, running: boolean): OperationId | null {
        design();
    }

    circle(body: uint32): uint32 | null {
        design();
    }
}
