import type { ImplicitlyCopyable } from "@platform/core";
import type { Source } from "../frame/source.js";

import { Id } from "@base/identity/id";
import { type Binding } from "../../tree/binding.js";
import { type ExpressionId } from "../frame/frame.js";
import { type Guard } from "@program/targets/control/events";
import { is, type uint32, Error } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { Ordered, OrderedStart, StepRef } from "@program/targets/control/cleanup";
import { EntryKey as NextEntry } from "@program/targets/control/events";
import { Hold, Declare, Assign } from "../../tree/statement.js";
import { Type, Parameter } from "../../tree/type.js";
import { Truth } from "../../tree/expression.js";

import { writeOrdered } from "./ordered.js";
import { writeStep } from "./general.js";
import { applyChanges } from "./ends.js";

import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Departure, EntryKey } from "@program/targets/control/events";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Cleanup } from "@program/targets/control/cleanup";
import type { List } from "@platform/list";
import type { Region } from "@program/targets/control/cleanup";
import type { BindingRef, Point } from "@core/bodies/structure";

export class Prepared implements ImplicitlyCopyable {
    readonly place: ExpressionId;
    readonly slot: BindingRef | null;
    readonly value: ExpressionId;
    readonly written: BindingRef | null;
    constructor(place: ExpressionId, value: ExpressionId, slot: BindingRef | null, written: BindingRef | null) {
        this.written = written;
        this.place = place;
        this.slot = slot;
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
