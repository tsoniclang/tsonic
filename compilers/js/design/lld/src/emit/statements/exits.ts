import type { StatementRef } from "@core/bodies/structure";
import type { Label } from "../../tree/binding.js";
import type { Id } from "@base/identity/id";
/** [lld] Match the supplied destination and surviving pending transfer with a native transfer. */
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Arrival, Departure, Pending } from "@program/targets/control/events";

/** [lld] Save the pending payload and context, then enter the named projected entry. A failed action replaces the payload only as supplied. */
export function depart(frame: mut<Frame>, source: Source, transfer: Departure): void {
    design();
}

/** [lld] Enter the indicated continuation, catch or finally, or complete a return, throw, labelled jump or producer close. */
export function arrive(frame: mut<Frame>, source: Source, target: Arrival, pending: Pending): void {
    design();
}

/** [lld] Read a label already referenced by a jump. A loop never requests one just for its header. */
export function usedLabel(frame: Frame, id: StatementRef, step: boolean): Id<Label> | null {
    design();
}

/** [lld] Allocate a native label on demand for a loop exit or a loop step. */
export function label(frame: mut<Frame>, id: StatementRef, step: boolean): Id<Label> {
    design();
}

/** [lld] Read the target of a continue directly. Exit its body through the selected step, post-test or explicit continuation work when present. Otherwise continue the native loop. A break targets the loop exit. */
export function jump(frame: mut<Frame>, source: Source, id: StatementRef, again: boolean): void {
    design();
}
