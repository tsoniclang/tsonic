import type { Source } from "./frame/source.js";
import type { RoutineForm } from "../tree/routine.js";
/** [lld] Emit one native routine from a closed selected body. No code or binding scan precedes the five reads. */
import { design } from "../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Domain } from "@program/targets/control/bodies";
import type { Layout } from "../layout/layout.js";
import type { Routine } from "../tree/routine.js";
import type { Link } from "./frame/link.js";

/** [lld] Read selectedBody, choose Homes for the ordered bindings, projectCleanup once, then writeStatement on the root. Bind signature inputs, captures and any executor. Finish the chosen native routine or record a located refusal on link. */
export function writeBody(link: mut<Link>, program: Program, layout: Layout, number: uint32, domain: Domain): Routine {
    design();
}

/** [lld] Pick the native routine form from the selected form and unopened producer duties. */
export function routineForm(source: Source): RoutineForm {
    design();
}
