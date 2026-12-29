import { BindingRef, StatementRef } from "@core/bodies/structure";
import { EndValue, EndRange, EndOffer, type End } from "@program/targets/control/cleanup";
import { Declare } from "../../tree/statement.js";
import { Syntax } from "../../tree/expression.js";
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

function endRoot(work: End): BindingRef | null {
    if (is<EndValue>(work)) {
        const root = work.value.root;
        return is<BindingRef>(root) ? root : null;
    }
    if (is<EndRange>(work)) {
        return work.source;
    }
    return is<EndOffer>(work) ? work.value : work.binding;
}

export function prepareScope(frame: mut<Frame>, source: Source, region: Ordered, scope: uint32): uint32 | null {
    for (let i: uint32 = 0; i < rowCount(region.ends); i += 1) {
        const end = rowAt(region.ends, i);
        const root = endRoot(end.work);
        if (root === null) {
            continue;
        }
        const binding = source.body.binding(root);
        if (binding.scope.position !== scope) {
            continue;
        }
        const active = end.activeFrom;
        if (rowCount(region.ends) === 1 && active !== null && is<StatementRef>(active.node)) {
            return active.node.position;
        }
        if (binding.declaration === null) {
            continue;
        }
        const local = frame.homes.local(root);
        if (!frame.outer.contains(local)) {
            const initial = frame.add(new Syntax(["default"], []));
            frame.emit(new Declare(local, initial, false));
            frame.outer.insert(local);
        }
    }
    return null;
}
