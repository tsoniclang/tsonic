import type { Departure } from "@program/targets/control/events";
import { StatementRef, Enter } from "@core/bodies/structure";
import { Raise } from "../../tree/statement.js";
import { enterCleanup } from "./entries.js";
import { rowAt, rowCount } from "@platform/list";
import { OrderedStart } from "@program/targets/control/cleanup";
import { mark } from "../frame/frame.js";
import { If, Try } from "../../tree/statement.js";
import { applyChanges, flag, writeEnd } from "./ends.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Ordered, Entry } from "@program/targets/control/cleanup";

export function writeOrdered(frame: mut<Frame>, source: Source, entry: Entry, region: Ordered): void {
    const start = entry.start;
    if (!is<OrderedStart>(start)) {
        throw new Error("Missing ordered cleanup index");
    }
    const failure: borrow<Departure | null> = entry.onFailure;
    if (failure === null) {
        suffix(frame, source, region, start.index);
        return;
    }
    const handler = frame.routine.child();
    frame.routine.enter(handler);
    enterCleanup(frame, source, failure, null);
    if (frame.routine.blocks[handler].nodes.len() === 0) {
        frame.routine.leave();
        suffix(frame, source, region, start.index);
        return;
    }
    frame.emit(new Raise(null));
    frame.routine.leave();
    const body = frame.routine.child();
    frame.routine.enter(body);
    suffix(frame, source, region, start.index);
    frame.routine.leave();
    frame.emit(new Try(body, null, handler, null));
}

export function suffix(frame: mut<Frame>, source: Source, region: Ordered, first: uint32): void {
    const origin = frame.line;
    const blockAtEntry = frame.routine.current;
    let remaining: uint32 = 0;
    for (let i: uint32 = first; i < rowCount(region.ends); i += 1) {
        const item = rowAt(region.ends, i);
        const more = item.fails && i + 1 < rowCount(region.ends);
        if (more) {
            const block = frame.routine.child();
            const next = frame.routine.child();
            frame.emit(new Try(block, null, null, next));
            frame.routine.enter(block);
            remaining = next;
        }
        frame.line = mark(source.program, source.layout.sourceRoot, item.site);
        const guard = item.condition;
        if (guard !== null) {
            const yes = frame.routine.child();
            const test = flag(frame, guard, true);
            frame.emit(new If(test, yes, null));
            frame.routine.enter(yes);
        }
        applyChanges(frame, source, item.before);
        writeEnd(frame, source, item.work);
        if (guard !== null) {
            frame.routine.leave();
        }
        if (more) {
            frame.routine.leave();
            frame.routine.enter(remaining);
        }
    }
    frame.routine.enter(blockAtEntry);
    frame.line = origin;
}

export function protectedStart(region: Ordered): Enter | StatementRef | null {
    if (rowCount(region.ends) !== 1) {
        return null;
    }
    const end = rowAt(region.ends, 0);
    const active = end.activeFrom;
    if (active === null || end.condition !== null) {
        return null;
    }
    if (is<Enter>(active)) {
        return active;
    }
    if (!is<StatementRef>(active.node)) {
        return null;
    }
    return active.node;
}
