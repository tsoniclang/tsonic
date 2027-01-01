/** [lld]
 * Owns: Structural comparison of two selected statements at the same template position.
 * Excludes: Equivalence of individual uses, event outcomes and cleanup plans.
 *
 * Compare the selected loop, pattern, update, choice and exit details, including optional
 * links, in local order. Compare synchronous traversal by protocol, request, delivery and
 * close. Keep producer, offer and waiting state separate without a frame correspondence.
 * Require a typed decision on the final alternative of every kind.
 */
import type { EntryOrder } from "./control/cleanup.js";
import { design } from "../../design.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Statement } from "./control/bodies.js";

export function statement(a: Statement, b: Statement, first: TypeId, second: TypeId, order: EntryOrder): boolean {
    design();
}
