import { type Frame, mark } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Ordered } from "@program/targets/control/cleanup";
import { rowAt, rowCount } from "@platform/list";
import { Try, If } from "../../tree/statement.js";
import { flag, applyChanges, writeEnd } from "./ends.js";
import { Enter, StatementRef } from "@core/bodies/structure";

export function suffix(frame: mut<Frame>, source: Source, region: Ordered, first: uint32, limit: uint32): void {
    const origin = frame.line;
    const blockAtEntry = frame.routine.current;
    let remaining: uint32 = 0;
    for (let i: uint32 = first; i < limit; i += 1) {
        const item = rowAt(region.ends, i);
        const more = item.fails && i + 1 < limit;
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

export function protectedStarts(region: Ordered): (Enter | StatementRef)[] {
    let result: (Enter | StatementRef)[] = [];
    for (let i: uint32 = 0; i < rowCount(region.ends); i += 1) {
        const end = rowAt(region.ends, i);
        const active = end.activeFrom;
        if (active === null || end.condition !== null) {
            return [];
        }
        if (is<Enter>(active)) {
            result.push(active);
        } else if (is<StatementRef>(active.node)) {
            result.push(active.node);
        } else {
            return [];
        }
    }
    return move(result);
}
