import { AfterLoop, Caller, type Destination, LoopBody, LoopStep } from "@core/bodies/release";
import { Value } from "@core/bodies/ways";
import type { LoopScope, Routine } from "../../tree/routine.js";
import {
    Break,
    Continue,
    Goto,
    Label,
    giveResult,
    loopTest,
    loopStep,
    loopDone,
    Return,
} from "../../tree/statement.js";

// A result with storage transfers after the last protected scope has ended.
export function jump(to: Destination, routine: mut<Routine>): void {
    if (is<AfterLoop | LoopBody | LoopStep>(to)) {
        const mark = to.loop.position;
        if (routine.loops.len() === 0) {
            throw new Error("Transfer outside a loop");
        }
        const current: borrow<LoopScope> = routine.loops[routine.loops.len() - 1];
        if (current.mark === mark) {
            if (is<AfterLoop>(to) && routine.switches === current.switches) {
                routine.add(new Break());
                return;
            }
            if (!is<AfterLoop>(to) && (!current.step || (is<LoopBody>(to) && current.stepping))) {
                routine.add(new Continue());
                return;
            }
        }
        const part = is<AfterLoop>(to) ? loopDone : is<LoopStep>(to) ? loopStep : loopTest;
        routine.crossings.insert(`L${mark}_${part.suffix}`);
        routine.add(new Goto(new Label(mark, part)));
    } else if (is<Caller>(to)) {
        const result = to.result;
        if (!is<Value>(result)) {
            routine.add(new Return(null));
        } else if (routine.slots[result.slot.position].type.storage()) {
            routine.returns.insert(result.slot.position);
            routine.add(new Goto(new Label(result.slot.position, giveResult)));
        } else {
            routine.add(new Return(result.slot.position));
        }
    } else {
        throw new Error("Expected a caller or loop destination");
    }
}
