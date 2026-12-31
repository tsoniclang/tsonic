import { Id } from "@base/identity/id";
import type { BindingRef, Point } from "@core/bodies/structure";
import { is } from "@platform/core";
import type { ImplicitlyCopyable, mut, uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { List } from "@platform/list";
import type { SelectedBody } from "@program/targets/control/bodies";
import { StepRef, Action, Install } from "@program/targets/control/cleanup";
import type { Cleanup, Region } from "@program/targets/control/cleanup";
import type { EntryKey, Guard } from "@program/targets/control/events";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Binding } from "../../tree/binding.js";
import { Declare } from "../../tree/statement.js";
import { Parameter, Type } from "../../tree/type.js";

export class Prepared implements ImplicitlyCopyable {
    readonly place: ExpressionId;
    // Length of the selected path, which tells an end of the whole place from an end of a part.
    readonly depth: uint32;
    // The exchange has stored the value already.
    installed: boolean;
    readonly value: ExpressionId;
    readonly written: BindingRef | null;
    constructor(place: ExpressionId, value: ExpressionId, depth: uint32, written: BindingRef | null) {
        this.written = written;
        this.place = place;
        this.depth = depth;
        this.installed = false;
        this.value = value;
    }
}

export class RangeCall implements ImplicitlyCopyable {
    readonly at: Point;
    readonly value: ExpressionId;
    constructor(at: Point, value: ExpressionId) {
        this.at = at;
        this.value = value;
    }
}

// The store replaces its place and has nothing else to do before or after.
export function onlyInstalls(page: Source, entry: EntryKey): boolean {
    const plan = rowAt(page.cleanup.entries, entry.position);
    const start = plan.start;
    if (!is<StepRef>(start) || rowCount(plan.sample) !== 0 || rowCount(plan.changes) !== 0) {
        return false;
    }
    const step = rowAt(rowAt(page.cleanup.generals, start.plan.position).steps, start.position);
    return is<Action>(step) && is<Install>(step.work) && rowCount(step.before) === 0;
}

export type CleanupInput = Prepared | RangeCall | BindingRef | null;

export function projectCleanup(body: SelectedBody, retained: List<BindingRef>): Cleanup {
    return body.cleanup(retained, null);
}

export function enterRegion(frame: mut<Frame>, region: Region | null): void {
    if (region === null) {
        return;
    }
    for (let i: uint32 = 0; i < rowCount(region.initial); i += 1) {
        const initial = rowAt(region.initial, i);
        const home = frame.flag(initial.guard);
        if (initial.initialRead || initial.rewritten) {
            frame.tree.markWrite(home);
        }
        frame.statement(new Declare(new Parameter(home, new Type("bool", null, null, null))));
        if (initial.initialRead) {
            frame.mark(home, initial.value);
        }
    }
}

export function sampled(frame: mut<Frame>, guard: Guard): ExpressionId {
    const home = frame.flag(guard);
    let i = frame.sample.count();
    while (i !== 0) {
        i -= 1;
        if (frame.sample.leftAt(i) === home.position) {
            return frame.tree.read(new Id<Binding>(frame.sample.valueAt(i)));
        }
    }
    return frame.tree.read(home);
}
