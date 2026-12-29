/** [lld]
 * Owns: A value that somebody has to finish is put into shared storage or a closure (open ownership)
 * Excludes: An object behind an interface, which `program/templates/groups` checks
 */

import { design } from "../../design.js";
import type { Body } from "../../core/bodies/body.js";
import type { ClosureBuild } from "../../core/operations/build.js";
import { type Call } from "../../core/operations/call.js";
import type { Edge } from "../../core/bodies/edge.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type SlotId } from "../../core/storage/slot.js";
import { type mut } from "../../platform/core.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Holdings, Records } from "../places/records.js";

export function refused(records: Records, body: Body, slot: SlotId): boolean {
    design();
}

export function stored(records: mut<Records>, body: Body, row: Call, operation: OperationId): void {
    design();
}

export function delivered(records: mut<Records>, body: Body, item: SlotId, operation: OperationId): void {
    design();
}

export function listed(records: mut<Records>, type: TypeId, operation: OperationId): void {
    design();
}

export function enclosed(records: mut<Records>, body: Body, row: ClosureBuild): void {
    design();
}

export function keepCaptures(records: mut<Records>, body: Body, held: Holdings, edge: Edge): void {
    design();
}
