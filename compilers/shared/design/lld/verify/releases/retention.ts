/** [lld]
 * Owns: What one body stores in a persistent place, and which inputs it keeps
 * Excludes: The state of loans
 */

import { design } from "../../design.js";
import type { ClosureBuild } from "../../core/operations/build.js";
import { type Call, SlotTarget } from "../../core/operations/call.js";
import { type BodyId, type ExternalId, type InstanceId } from "../../core/storage/key.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type SlotId } from "../../core/storage/slot.js";
import type { RegionId } from "../../flow/regions.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Ledger } from "../places/access.js";
import { type Demands } from "../places/demands.js";
import type { Evidence } from "../state/evidence.js";
import type { Handover } from "./handover.js";
import type { Records } from "../places/records.js";
import type { Lending, SupportId } from "../state/supports.js";

export function stored(handover: mut<Handover>, ledger: Ledger, region: RegionId): boolean {
    design();
}

export function persist(
    handover: mut<Handover>,
    ledger: Ledger,
    loans: List<SupportId>,
    value: SlotId,
    operation: OperationId,
): boolean {
    design();
}

export function started(handover: mut<Handover>, ledger: mut<Ledger>, operation: OperationId): void {
    design();
}

export function crossed(handover: mut<Handover>, records: Records): void {
    design();
}

export function passed(handover: mut<Handover>, ledger: mut<Ledger>, held: Lending, row: Call): void {
    design();
}

export class Seen implements ImplicitlyCopyable {
    readonly signature: TypeId;
    readonly callee: TypeId;
    readonly slot: SlotTarget | null;

    constructor(signature: TypeId, callee: TypeId, slot: SlotTarget | null) {
        design();
    }
}

export function convert(
    demands: mut<Demands>,
    evidence: Evidence,
    body: BodyId | ExternalId,
    seen: Seen,
    site: Span,
): void {
    design();
}

export function received(demands: mut<Demands>, evidence: Evidence, body: InstanceId, site: Span): void {
    design();
}

export function enclosed(
    handover: mut<Handover>,
    ledger: mut<Ledger>,
    held: Lending,
    row: ClosureBuild,
    operation: OperationId,
): void {
    design();
}
