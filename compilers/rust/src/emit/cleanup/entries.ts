import { Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import type { Source } from "../frame/source.js";
import { Id } from "@base/identity/id";
import type { Binding } from "../../tree/binding.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import { type Departure, type EntryKey, type Guard, EntryKey as NextEntry } from "@program/targets/control/events";
import { type List, rowAt, rowCount } from "@platform/list";
import {
    type Cleanup,
    Ordered,
    OrderedStart,
    type Region,
    StepRef,
    Action,
    Install,
} from "@program/targets/control/cleanup";
import { Assign, Declare, Hold } from "../../tree/statement.js";
import { Parameter, Type } from "../../tree/type.js";
import { Truth } from "../../tree/expression.js";
import { writeOrdered } from "./ordered.js";
import { writeStep } from "./general.js";
import { applyChanges } from "./ends.js";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { BindingRef, Point } from "@core/bodies/structure";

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
    return body.cleanup(retained);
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
            const value = frame.expression(new Truth(initial.value));
            frame.statement(new Assign(home, value));
        }
    }
}

export function enterCleanup(frame: mut<Frame>, page: Source, departure: Departure, input: CleanupInput): void {
    entryBlock(frame, page, departure.entry, input);
}

export function entryBlock(frame: mut<Frame>, page: Source, key: EntryKey, input: CleanupInput): void {
    const effective = page.cleanup.first(key);
    if (!is<NextEntry>(effective)) {
        return;
    }
    const entry = rowAt(page.cleanup.entries, effective.position);
    if (entry.key.owner.serial !== key.owner.serial) {
        throw new Error("Rust end in the wrong activation");
    }
    const level = frame.sample.count();
    for (let i: uint32 = 0; i < rowCount(entry.sample); i += 1) {
        const guard = rowAt(entry.sample, i);
        const home = frame.flag(guard);
        const saved = frame.fresh();
        const value = frame.tree.read(home);
        frame.statement(new Hold(saved, value));
        frame.sample.insert(home.position, level, saved.position);
    }
    applyChanges(frame, entry.changes);
    const start = entry.start;
    if (is<OrderedStart>(start)) {
        const scope = entry.scope;
        if (scope === null) {
            throw new Error("Missing ordered Rust end region");
        }
        const region = rowAt(page.cleanup.regions, scope.position);
        if (region === null || !is<Ordered>(region.form)) {
            throw new Error("Missing ordered Rust end");
        }
        writeOrdered(frame, page, entry, region.form, input);
    } else if (is<StepRef>(start)) {
        writeStep(frame, page, start, input, null);
    }

    while (frame.sample.count() > level) {
        frame.sample.pop();
    }
    const next = entry.success;
    if (is<NextEntry>(next)) {
        entryBlock(frame, page, next, input);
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
