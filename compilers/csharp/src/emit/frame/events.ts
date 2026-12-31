import { groupRole } from "@program/targets/selection/suggestions";
import type { Frame } from "./frame.js";
import { Type } from "../../tree/type.js";
import { If } from "../../tree/statement.js";
import { Reference, Syntax } from "../../tree/expression.js";
import { Arrive, type NativeGroup } from "@program/targets/control/cleanup";
import { rowAt, rowCount } from "@platform/list";
import { StatementRef, type Point } from "@core/bodies/structure";
import type { Source } from "./source.js";
import {
    type SelectedBody,
    type Signal,
    impossibleSignal,
    nativeSignal,
    writtenSignal,
    signalCompleted,
    signalYes,
    signalNo,
} from "@program/targets/control/bodies";
import { type Event, type Outcome, Path, Impossible, ContinueHere, Outcomes } from "@program/targets/control/events";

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
        const home = frame.temporary(new Type("uint"), groupRole.names(null));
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

export function handled(
    frame: mut<Frame>,
    event: Event,
    row: uint32 | NativeGroup,
    signal: Signal,
    answer: Outcome | null,
): void {
    if (answer !== null) {
        const how = is<Impossible>(answer) ? impossibleSignal : is<ContinueHere>(answer) ? nativeSignal : writtenSignal;
        frame.emission.handle(event, row, signal, how);
    }
}

export function decisionAt(frame: mut<Frame>, source: Source, point: Point | null): void {
    if (point !== null) {
        const event = eventAt(source.body, point);
        nativeAt(frame, source, event, signalYes);
        nativeAt(frame, source, event, signalNo);
        if (event.reachable) {
            const groups = source.cleanup.nativeGroups(event);
            for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
                const group = rowAt(groups, i);
                if (is<Impossible>(event.at(group.representative).completed)) {
                    frame.emission.handle(event, group, signalCompleted, impossibleSignal);
                }
            }
        }
    }
}

export function nativeAt(frame: mut<Frame>, source: Source, event: Event, signal: Signal): void {
    if (!event.reachable) {
        return;
    }
    const groups = source.cleanup.nativeGroups(event);
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        const group = rowAt(groups, i);
        const answer = signal.outcome(event.at(group.representative));
        if (is<Impossible>(answer)) {
            frame.emission.handle(event, group, signal, impossibleSignal);
        } else if (
            is<ContinueHere>(answer) ||
            (is<Path>(answer) && is<Arrive>(source.cleanup.first(answer.transfer.entry)))
        ) {
            frame.emission.handle(event, group, signal, nativeSignal);
        }
    }
}
