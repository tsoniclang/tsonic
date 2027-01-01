import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { Selection } from "@program/targets/publication/select";

/** [lld] Check Facts.driver against the available native executor and report the first selected unsupported dependency. */
export function checkDriver(program: Program, selection: Selection): Refusal | null {
    design();
}

/** [lld] Before module output, report JS_PROVIDER at the first selected demand requiring actual device code or a raw native address. A host launch using the specified unavailable device contract needs neither. */
export function checkDevice(program: Program, selection: Selection): Refusal | null {
    design();
}
