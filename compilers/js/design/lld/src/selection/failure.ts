import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { Selection } from "@program/targets/selection/selection";

export function checkDriver(program: Program, selection: Selection): Refusal | null {
    design();
}
