import { BreakExit, ContinueExit, type Exit, ReturnExit } from "@core/operations/control";
import { Jump, Label, Return } from "../../tree/statement.js";

export function jump(exit: Exit): Jump | Return | null {
    if (is<ReturnExit>(exit)) {
        const result = exit.value;
        return new Return(result === null ? null : result.position);
    }
    if (is<BreakExit>(exit)) return new Jump(new Label(exit.loop.position, "done"));
    if (is<ContinueExit>(exit)) return new Jump(new Label(exit.loop.position, "step"));
    return null;
}
