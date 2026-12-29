/** [lld]
 * Owns: Identify a checked loop guard at its original phase
 * Excludes: Choosing native loop syntax
 */

import { design } from "../../design.js";
import { LoopBody, LoopStep } from "../../core/bodies/release.js";
import type { Verified } from "../../core/bodies/verified.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type ImplicitlyCopyable } from "../../platform/core.js";
import { type Nesting } from "./nesting.js";

export class LoopGuard implements ImplicitlyCopyable {
    readonly phase: LoopBody | LoopStep;
    readonly scope: OperationId;
    readonly choice: OperationId;
    readonly exit: OperationId;

    constructor(phase: LoopBody | LoopStep, scope: OperationId, choice: OperationId, exit: OperationId) {
        design();
    }
}

export function guard(code: Verified, nesting: Nesting, loop: OperationId): LoopGuard | null {
    design();
}
