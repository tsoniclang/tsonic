import { design } from "../../design.js";
import type { Block } from "@core/storage/block";
import { Refusal } from "@program/targets/refusal";
import { type Routine } from "../tree/routine.js";
import { type ScopeId } from "@core/storage/marks";
import type { Plan } from "./slots/plan.js";

export function scope(plan: Plan, mark: ScopeId, block: Block, routine: mut<Routine>): Refusal | null {
    design();
}
