import { rowAt, rowCount } from "@platform/list";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import { Store, type Update } from "@core/bodies/statements";
import { type Point } from "@core/bodies/structure";
import { type Work, Action, Install, InstallValue, StepRef } from "@program/targets/control/cleanup";
import { EntryKey, type Use } from "@program/targets/control/events";
import type { Block } from "../../tree/block.js";
import { Assign } from "../../tree/expression.js";
import { applyChanges } from "../cleanup/ends.js";
import { enterCleanup } from "../cleanup/entries.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { type Address, content, Stored } from "../values/place.js";

export function replace(
    frame: mut<Frame>,
    source: Source,
    node: Store<Use> | Update<Use>,
    destination: Address,
    value: Stored,
): void {
    const before = is<Store<Use>>(node) ? node.replace : node.replace;
    const after = is<Store<Use>>(node) ? node.install : node.install;
    const event = eventAt(source.body, before);
    const entry = outcomesAt(event, frame.context, source.cleanup).replacement;
    // The right operand is observed even if ending the old owner subsequently fails.
    const simple = entry === null || direct(source, entry);
    const prepared =
        simple && rowCount(event.changes) === 0 ? value : new Stored(frame.keep(value.value, "next"), value.key);
    applyChanges(frame, event.changes);
    const assignment = install(frame, source, destination, prepared, after);
    if (entry !== null && !simple) {
        enterCleanup(frame, source, entry, assignment);
        return;
    }
    for (let i: uint32 = 0; i < assignment.count; i += 1) {
        const item = frame.link.tree.identity(assignment, i);
        frame.include(item);
    }
}

export function install(
    frame: mut<Frame>,
    source: Source,
    destination: Address,
    value: Stored,
    action: Point | InstallValue,
): Block {
    const at = is<InstallValue>(action) ? action.at : action;
    frame.enter();
    const target = content(frame.link.tree, destination);
    const write = frame.link.tree.expressions.add(new Assign(target, value.value));
    frame.effect(write);
    applyChanges(frame, eventAt(source.body, at).changes);
    const items = frame.leave();
    return frame.link.tree.block(items);
}

function direct(source: Source, key: EntryKey): boolean {
    const entry = rowAt(source.cleanup.entries, key.position);
    const start = entry.start;
    if (
        !is<StepRef>(start) ||
        rowCount(entry.sample) !== 0 ||
        rowCount(entry.changes) !== 0 ||
        is<EntryKey>(entry.success) ||
        entry.onFailure !== null
    ) {
        return false;
    }
    const plan = rowAt(source.cleanup.generals, start.plan.position);
    const step = rowAt(plan.steps, start.position);
    if (!is<Action>(step) || rowCount(step.before) !== 0 || step.success !== null || step.failure !== null) {
        return false;
    }
    const work: borrow<Work> = step.work;
    return is<Install>(work) && work.entry.owner.serial === key.owner.serial && work.entry.position === key.position;
}
