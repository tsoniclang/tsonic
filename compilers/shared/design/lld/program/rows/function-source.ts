/** [lld]
 * Owns: Resolve a whole function origin against program constants for both thread transfers and kernel inputs
 * Excludes: Permission to run the function
 */

import { design } from "../../design.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { type Fillers } from "../../core/bodies/fillers.js";
import { ClosureBuild } from "../../core/operations/build.js";
import type { Call } from "../../core/operations/call.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type ConstantId } from "../../core/storage/constant.js";
import type { InstanceId } from "../../core/storage/key.js";
import type { Taken } from "../../core/storage/place.js";
import type { SlotId } from "../../core/storage/slot.js";
import { type uint32 } from "../../platform/core.js";
import type { ProgramRows } from "./program.js";

export function argument(rows: BodyRows, call: Call, position: uint32): Taken {
    design();
}

export type FunctionSource = SlotId | OperationId | InstanceId;

export function functionSource(
    program: ProgramRows,
    rows: BodyRows,
    fillers: Fillers,
    value: Taken,
    known: ((slot: SlotId) => boolean) | null,
): FunctionSource | null {
    design();
}

export function namedFunction(program: ProgramRows, id: ConstantId): InstanceId | null {
    design();
}

export function buildAt(rows: BodyRows, id: OperationId): ClosureBuild {
    design();
}
