import { design } from "../../../design.js";
import { type Routine } from "../../tree/routine.js";
import type { Plan } from "./plan.js";
import type { Assign } from "../../tree/statement.js";

export function lendReads(plan: Plan, routine: mut<Routine>): void {
    design();
}

export function bindRead(item: mut<Assign>, routine: Routine): void {
    design();
}
