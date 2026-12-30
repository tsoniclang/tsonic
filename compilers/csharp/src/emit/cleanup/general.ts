import type { Frame } from "../frame/frame.js";
import type { StepRef } from "@program/targets/control/cleanup";
import { Goto } from "../../tree/statement.js";
import type { ImplicitlyCopyable } from "@platform/core";

export function jump(
    frame: mut<Frame>,
    pending: mut<uint32[]>,
    next: StepRef | null,
    base: uint32,
    finish: uint32,
): void {
    if (next === null) {
        frame.emit(new Goto(finish));
    } else {
        pending.push(next.position);
        frame.emit(new Goto(base + next.position));
    }
}

export class ContentCall implements ImplicitlyCopyable {
    readonly expression: uint32;
    constructor(expression: uint32) {
        this.expression = expression;
    }
}
