import { design } from "../../../design.js";
import type { Shapes } from "../../layout/size.js";
import type { Body } from "@core/bodies/body";
import type { Call } from "@core/operations/call";
import { type Bound } from "@core/operations/compute";
import type { Split } from "@core/operations/split";
import { ListAction, type SliceAction } from "@core/operations/machine";
import type { Routine } from "../../tree/routine.js";
import { Assign } from "../../tree/statement.js";
import type { Plan } from "../slots/plan.js";
import type { OperationId } from "@core/operations/operation";

export function listCall(shapes: Shapes, rows: Body, row: Call, op: ListAction | SliceAction): Assign | null {
    design();
}

export function bound(shapes: Shapes, rows: Body, row: Bound): Assign | null {
    design();
}

export function split(plan: Plan, id: OperationId, row: Split, routine: mut<Routine>): boolean {
    design();
}
