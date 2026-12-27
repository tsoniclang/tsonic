import { AfterLoop, Caller, type Destination, LoopBody, LoopStep } from "@core/bodies/release";
import { Value } from "@core/bodies/ways";
import type { Routine } from "../../tree/routine.js";
import { Goto, Label, giveResult, loopTest, loopStep, loopDone, Return } from "../../tree/statement.js";

// A result with storage transfers after the last protected scope has ended.
export function jump(to: Destination, routine: mut<Routine>): void {
    if (is<AfterLoop>(to)) routine.statements.add(new Goto(new Label(to.loop.position, loopDone)));
    else if (is<LoopBody>(to)) routine.statements.add(new Goto(new Label(to.loop.position, loopTest)));
    else if (is<LoopStep>(to)) routine.statements.add(new Goto(new Label(to.loop.position, loopStep)));
    else if (is<Caller>(to)) {
        const result = to.result;
        if (!is<Value>(result)) routine.statements.add(new Return(null));
        else if (routine.slots[result.slot.position].type.storage()) {
            routine.returns.add(result.slot.position);
            routine.statements.add(new Goto(new Label(result.slot.position, giveResult)));
        } else routine.statements.add(new Return(result.slot.position));
    } else throw new Error("Expected a caller or loop destination");
}
