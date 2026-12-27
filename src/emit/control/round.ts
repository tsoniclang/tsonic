import type { Yield } from "@core/operations/control";
import { Error, type mut } from "@platform/core";
import { If } from "../../tree/statement.js";
import { invoke1, invoke2 } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { taken } from "../slots/operand.js";
import { negated } from "./control.js";
import { roundOf } from "./finalizer.js";
import type { Jumps } from "./jump.js";
import type { Scopes } from "./scope.js";
import { leaveClosed } from "./suspend.js";

// Yield in a consuming entry. Only the stop bit crosses this boundary.
// A pending finalizer has the same close continuation as in a request.
export function offer(frame: mut<Frame>, source: Source, scopes: mut<Scopes>, jumps: mut<Jumps>, operation: Yield): void {
    const visit = frame.visitor;
    if (visit === null) throw new Error("Expected a consumer at Yield");
    const item = taken(frame, source, operation.value);
    const loop = frame.loop;
    const call = loop === null ? invoke1(frame.link.tree, visit, item) : invoke2(frame.link.tree, visit, loop, item);
    const stop = negated(frame.link.tree, call);
    const starts = scopes.suspensions(frame.current);
    frame.enter();
    const guard = scopes.closed(frame, starts);
    if (guard === null) leaveClosed(frame);
    else jumps.out(frame, roundOf(guard.protect));
    const closing = frame.leave();
    const block = frame.link.tree.block(closing);
    frame.statement(new If(stop, block, null));
}
