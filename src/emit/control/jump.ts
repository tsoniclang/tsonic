import { BreakExit, ContinueExit, type Exit, ReturnExit } from "@core/operations/control";
import { Goto, Label, loopStep, loopDone, Return } from "../../tree/statement.js";

export function jump(exit: Exit): Goto | Return | null {
    if (is<ReturnExit>(exit)) {
        const result = exit.value;
        return new Return(result === null ? null : result.position);
    }
    if (is<BreakExit>(exit)) return new Goto(new Label(exit.loop.position, loopDone));
    if (is<ContinueExit>(exit)) return new Goto(new Label(exit.loop.position, loopStep));
    return null;
}
