/** [lld]
 * Owns: The native job at an input that ends with its receiver.
 * Excludes: Visiting operands or recovering a shared decision.
 */

import type { ExternalId } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { Source } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Call } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import type { Invocation } from "@program/targets/control/bodies";

/** [lld] Read the receiver binding at the native input position. The bridge signature and its callers share this test. */
export function receiverJob(program: Program, id: ExternalId, position: uint32): boolean {
    design();
}

/** [lld] Return the final native job for a written input bound to its receiver.
 * Use the supplied callable form, including a saved Send pointer. For a selected scoped worker,
 * retain the bounded callable as its owned input and record the worker routine and failure fact.
 * Only a direct submission can unpack a written closure into a record. Return null for ordinary delivery. */
export function jobAt(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    input: uint32,
    value: ExpressionId,
): ExpressionId | null {
    design();
}
