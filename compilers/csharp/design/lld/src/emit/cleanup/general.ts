import type { Frame } from "../frame/frame.js";
import type { StepRef } from "@program/targets/control/cleanup";
import { design } from "../../../design.js";
import type { ImplicitlyCopyable } from "@platform/core";

/** [lld] Follow a branching continuation or its shared terminal. */
export function jump(
    frame: mut<Frame>,
    pending: mut<uint32[]>,
    next: StepRef | null,
    base: uint32,
    finish: uint32,
): void {
    design();
}

/** [lld] A prepared operation whose native implementation shortens a range and ends all removed items. Consume it once in the supplied EndRange action, keeping the action’s residual failure branch. */
export class ContentCall implements ImplicitlyCopyable {
    readonly expression: uint32;

    constructor(expression: uint32) {
        design();
    }
}
