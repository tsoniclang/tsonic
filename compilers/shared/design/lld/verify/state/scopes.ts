/** [lld]
 * Owns: The slots of each scope, and those with a release in the order of release. Read the operations once from the
 *   end. The first fill seen for a slot gives its last filler. Record temporaries there, reversing the slots of a
 *   multiple result too, then named slots in reverse declaration order.
 * Excludes: The state
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import type { Body } from "../../core/bodies/body.js";
import { type ScopeId } from "../../core/storage/marks.js";
import type { OperationRow } from "../../core/operations/operation.js";
import { Origin } from "../../core/storage/origin.js";
import { type SlotId } from "../../core/storage/slot.js";
import { type uint32 } from "../../platform/core.js";
import type { SubjectId, Subjects } from "./subjects.js";

export class Scopes {
    /** [lld] Whether Begin opens the result. Both a clone and a constructor can build it. */
    builds: boolean;
    /** [lld] A result opened by the root statement. A clone opens its result inside a Construct expression. */
    receiver: SlotId | null;

    constructor(body: Body, subjects: Subjects, consuming: boolean) {
        design();
    }

    count(scope: ScopeId): uint32 {
        design();
    }
    at(scope: ScopeId, rank: uint32): SubjectId {
        design();
    }
    ownerCount(scope: ScopeId): uint32 {
        design();
    }
    owner(scope: ScopeId, rank: uint32): SubjectId {
        design();
    }

    rank(slot: SlotId): uint32 {
        design();
    }

    end(scope: ScopeId): Id<OperationRow> | null {
        design();
    }

    closing(body: Body, scope: ScopeId): Origin {
        design();
    }

    filler(slot: SlotId): Id<OperationRow> | null {
        design();
    }
}
