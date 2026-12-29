import type { Source } from "./frame/source.js";
import type { RoutineForm } from "../tree/routine.js";
/** [lld] Emit one native routine from a closed selected body. No code or binding scan precedes the five reads. */
import { design } from "../../design.js";
import type { mut } from "@platform/core";
import type { Routine } from "../tree/routine.js";
import type { Link } from "./frame/link.js";

/** [lld] Use the selected source, choose Homes for the ordered bindings, then writeStatement on the root. Clear the pending capture right of a consuming closure on entry, before body work. Bind signature inputs, captures and any executor. Finish the chosen native routine or record a located refusal on link. */
export function writeBody(link: mut<Link>, source: Source): Routine {
    design();
}

/** [lld] Pick the native routine form from the selected form and unopened producer duties. */
export function routineForm(source: Source): RoutineForm {
    design();
}
