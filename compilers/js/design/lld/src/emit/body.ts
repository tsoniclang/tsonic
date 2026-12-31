import type { StatementRef } from "@core/bodies/structure";
import type { Source } from "./frame/source.js";
import type { RoutineForm } from "../tree/routine.js";
/** [lld] Emit one native routine from a closed selected body. No code or binding scan precedes the five reads. */
import { design } from "../../design.js";
import type { mut } from "@platform/core";
import type { Anonymous } from "../tree/expression.js";
import type { Frame } from "./frame/frame.js";
import type { Link } from "./frame/link.js";

/** [lld] Use the selected source, open body.emission(source.cleanup), choose Homes for the ordered bindings, then writeStatement on the root. Check the record after emitting the body and initial close. Clear the pending capture right of a consuming closure on entry, before body work. Bind signature inputs, captures and any executor. Omit parameter comments when a receiver points to its class declaration instead of a parameter site. Install each Signature.homes input at its supplied destination before initial close, without inferring a home from parameter uses. Return form and routine together. With unopened work, use an ordinary outer function around the lazy generator and close guard. Keep observable argument setup outside. */
/** [lld] Reuse an unchanged scalar input for its unboxed initial home. Preserve storage requiring an address, change, copy or end. */
export function writeBody(link: mut<Link>, source: Source): Anonymous {
    design();
}

/** [lld] Pick the native routine form from the selected form and unopened producer duties. */
export function routineForm(source: Source): RoutineForm {
    design();
}

/** [lld] At a published entry validate both 128-bit integer domains and observe owned task arguments before body work or returning an unopened producer. */
function observeInputs(frame: mut<Frame>, source: Source): void {
    design();
}

/** [lld] Whether control can go on after the statement. Follow the last child of a Sequence and both parts of a Protected. A return, throw or close body ends it. The facts of a constructor also lead a return to the end of the body, so they do not decide this. */
function continues(source: Source, id: StatementRef): boolean {
    design();
}
