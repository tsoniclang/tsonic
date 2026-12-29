import { design } from "../../../design.js";
import type { Plan } from "../slots/plan.js";
import { type EdgeWay } from "@core/bodies/edge";
import type { OperationId } from "@core/operations/operation";
import type { ScopeId } from "@core/storage/marks";
import type { Region } from "@program/targets/control/regions";
import type { Routine } from "../../tree/routine.js";
import type { Frame } from "../frame/frame.js";

export function edge(frame: Frame, id: OperationId, way: EdgeWay, routine: mut<Routine>): void {
    design();
}

export function before(frame: Frame, id: OperationId, routine: mut<Routine>): boolean {
    design();
}

export function enter(frame: Frame, block: uint32 | null, routine: mut<Routine>): void {
    design();
}

export function openFailure(frame: Frame, id: OperationId, routine: mut<Routine>): boolean {
    design();
}

export function protects(plan: Plan, scope: ScopeId, region: Region, routine: Routine): boolean {
    design();
}

export function handler(frame: Frame, scope: ScopeId, region: Region, routine: mut<Routine>): void {
    design();
}
