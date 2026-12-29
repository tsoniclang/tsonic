import { design } from "../../../design.js";
import type { ContentCall } from "./entries.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { StepRef, Action } from "@program/targets/control/cleanup";

/** [lld] Give each supplied continuation one legal labelled destination. Follow the exact guard, action, residual failure and installation edges. Never compare suffixes. */
export function writeGeneral(
    frame: mut<Frame>,
    source: Source,
    start: StepRef,
    installation: uint32 | ContentCall | null,
): void {
    design();
}

/** [lld] Emit the supplied action and its residual failure work. Install the prepared operand once, including a null InstallValue.source for a just-computed value. A missing prepared operand in that case is an invalid writer state. For EndRange with a ContentCall emit the native operation here, without replaying the range. Do not forward the operation to the failure continuation. Only a handler with native work needs catch. */
function action(frame: mut<Frame>, source: Source, row: Action, installation: uint32 | ContentCall | null): void {
    design();
}

/** [lld] Follow a branching continuation or its shared terminal. */
function jump(frame: mut<Frame>, pending: mut<uint32[]>, next: StepRef | null, base: uint32, finish: uint32): void {
    design();
}
