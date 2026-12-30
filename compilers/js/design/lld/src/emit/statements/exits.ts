import { design } from "../../../design.js";
import { ReturnValue, type ThrowValue } from "@core/bodies/statements";
import type { Use } from "@program/targets/control/events";
import { Id } from "@base/identity/id";
import type { BindingRef, Point, StatementRef } from "@core/bodies/structure";
import { type mut } from "@platform/core";
import { Label } from "../../tree/binding.js";
import type { Stored } from "../frame/address.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] Allocate a native label on demand for a loop exit or a loop step. */
export function label(frame: mut<Frame>, id: StatementRef, step: boolean): Id<Label> {
    design();
}

/** [lld] Read the target of a continue directly. Exit its body through the selected step, post-test or explicit continuation work when present. Otherwise continue the native loop. A break targets the loop exit. */
export function jump(frame: mut<Frame>, source: Source, id: StatementRef, again: boolean): void {
    design();
}

/** [lld] Whether control can go on after the statement. Follow the last child of a Sequence and both parts of a Protected. A return, throw or close body ends it. The facts of a constructor also lead a return to the end of the body, so they do not decide this. */
export function continues(source: Source, id: StatementRef): boolean {
    design();
}

/** [lld] Take the left outcome at the supplied leave point and return its selected pending payload home, if any. The statement owns the departure, independently of its destination. */
export function depart(frame: mut<Frame>, source: Source, point: Point): BindingRef | null {
    design();
}

/** [lld] Evaluate a return or error once before explicit exit work. For a return, complete the supplied ReturnValue.install before taking its leave. A throw takes its own leave. Reuse the same payload written by Use.save. Otherwise write the selected pending home with storeSlot before explicit cleanup. Preserve the base and optional key separately. Emit a native return or throw with the expression directly only if both installation and departure are silent. */
export function arrive(
    frame: mut<Frame>,
    source: Source,
    node: ReturnValue<Use> | ThrowValue<Use>,
    result: Stored,
    saved: BindingRef | null,
): void {
    design();
}

/** [lld] Read a label already referenced by a jump. A loop never requests one just for its header. */
export function usedLabel(frame: Frame, id: StatementRef, step: boolean): Id<Label> | null {
    design();
}
