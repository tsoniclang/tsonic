import { Block } from "../../core/storage/block.js";
import { BreakExit, Choose, ContinueExit, Leave, Scope } from "../../core/operations/control.js";
import type { LoopId } from "../../core/storage/marks.js";
import { Origin, roleCondition, roleWritten } from "../../core/storage/origin.js";
import { Error, type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypedRows } from "../../typing/rows/body.js";
import type { ExpressionId } from "../../typing/rows/expressions.js";
import { predicate } from "../values/conditions.js";
import { expression } from "../expressions/expressions.js";
import type { Frame } from "../frame/frame.js";

// The written test runs at the start of each body, also after the step of a continue. That of a `do` runs in the step.
export function guard(frame: mut<Frame>, rows: TypedRows, id: ExpressionId, loop: LoopId): void {
    const origin = new Origin(rows.expressions.at(id).node, roleCondition);
    const scope = frame.builder.scope();
    frame.begin(scope, loop);
    const value = expression(frame, rows, id);
    if (frame.stopped()) return;
    const test = predicate(frame, rows, id, value);
    if (test !== null) {
        frame.arm();
        frame.emit(origin, new Leave(new BreakExit(loop)));
        const exit = frame.end();
        frame.emit(origin, new Choose(test, new Block(0, 0), exit));
    }
    const block = frame.end();
    frame.emit(origin, new Scope(scope, block));
}

export function jump(frame: mut<Frame>, node: NodeId, breaking: boolean, passed: uint32): void {
    const loop = frame.loopBehind(passed);
    if (loop === null) throw new Error("Jump outside checked loop");
    const origin = new Origin(node, roleWritten);
    if (breaking) frame.emit(origin, new Leave(new BreakExit(loop)));
    else frame.emit(origin, new Leave(new ContinueExit(loop)));
}
