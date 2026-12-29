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
    suffix(frame, source, region, start.index);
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
