import { design } from "../../../design.js";
import { type Target } from "@core/operations/call";
import type { Tree } from "../../tree/tree.js";
import type { Plan } from "../slots/plan.js";
import type { OperationId } from "@core/operations/operation";
import { Element, Scalar } from "@core/operations/control";
import type { Routine } from "../../tree/routine.js";

export function maker(plan: Plan, id: OperationId, target: Target, row: mut<Routine>): void {
    design();
}

export function round(row: mut<Routine>, id: OperationId): void {
    design();
}

export function begin(plan: Plan, loop: OperationId, routine: mut<Routine>): void {
    design();
}

export function scan(source: uint32, item: Element | Scalar, routine: mut<Routine>): void {
    design();
}

export function consumers(tree: mut<Tree>): void {
    design();
}
