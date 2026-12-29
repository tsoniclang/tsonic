import type { Frame } from "./frame.js";
import { Type } from "../../tree/type.js";
import { If } from "../../tree/statement.js";
import { Reference, Syntax } from "../../tree/expression.js";
import type { NativeGroup } from "@program/targets/control/cleanup";
import { rowAt, rowCount } from "@platform/list";
import { StatementRef, type Point } from "@core/bodies/structure";
import type { SelectedBody } from "@program/targets/control/bodies";
import { type Event, Outcomes } from "@program/targets/control/events";

export function eventAt(body: SelectedBody, point: Point): borrow<Event, body> {
    const node = point.node;
    if (is<StatementRef>(node)) {
        return rowAt(body.statement(node).events, point.phase);
    }
    return rowAt(body.expression(node).events, point.phase);
}

export function emitGroup(frame: mut<Frame>, event: Event, group: NativeGroup, count: uint32, block: uint32): void {
    if (frame.routine.blocks[block].nodes.len() === 0) {
        return;
    }
    if (count === 1) {
        frame.routine.appendPrefix(block);
        return;
    }
    const depth = frame.finalizers.len();
    if (depth === 0) {
        throw new Error("Native groups without an active finalizer");
    }
    const last = frame.finalizers[depth - 1];
    if (!frame.waiting.containsKey(last)) {
        const home = frame.temporary(new Type("uint"), "pending");
        frame.waiting.set(last, home);
    }
    const selector: uint32 = frame.waiting[last];
    let choices: string[] = [];
    for (let j: uint32 = 0; j < rowCount(group.indices); j += 1) {
        const index = rowAt(group.indices, j);
        const context = rowAt(event.at(index).context.waiting, 0);
        choices.push(`${context.entry}U`);
    }
    const home = frame.add(new Reference(selector));
    const matches = frame.add(new Syntax(["", " is " + choices.join(" or ")], [home]));
    frame.emit(new If(matches, block, null));
}

export function resumeAt(event: Event, index: uint32): borrow<Outcomes, event> {
    return event.at(index);
}
