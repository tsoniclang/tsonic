import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { StepRef } from "@program/targets/control/cleanup";

/** [lld] Give each supplied continuation one legal labelled destination. Follow the exact guard, action, residual failure and installation edges. Never compare suffixes. */
export function writeGeneral(frame: mut<Frame>, source: Source, start: StepRef, installation: uint32 | null): void {
    design();
}
