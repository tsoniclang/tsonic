import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { Selection } from "@program/targets/control/select";

/** [lld] Check Facts.driver against the available native executor and report the first selected unsupported dependency. */
export function checkDriver(program: Program, selection: Selection): Refusal | null {
    design();
}
