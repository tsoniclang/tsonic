import { rowAt, rowCount } from "@platform/list";
import { Action, Install, StepRef } from "@program/targets/control/cleanup";
import type { Source } from "../frame/source.js";
import type { Store as WrittenStore, Update as WrittenUpdate } from "@core/bodies/statements";
import type { Use } from "@program/targets/control/events";
import { BindingRef } from "@core/bodies/structure";
import { is, Error } from "@platform/core";
import { eventAt, outcomesAt } from "../frame/events.js";
import { entryBlock } from "../cleanup/entries.js";
import { applyChanges } from "../cleanup/ends.js";
import { location } from "../expressions/places.js";
import { Forms } from "../types/typing.js";
import { constant } from "../values/constant.js";
import { Store, Hold } from "../../tree/statement.js";

import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";

import type { Point } from "@core/bodies/structure";
import type { InstallValue } from "@program/targets/control/cleanup";

export function replace(
    frame: mut<Frame>,
    page: Source,
    node: WrittenStore<Use> | WrittenUpdate<Use>,
    place: ExpressionId,
    value: ExpressionId,
): void {
    const at = is<WrittenStore<Use>>(node) ? node.replace : node.replace;
    const installation = is<WrittenStore<Use>>(node) ? node.install : node.install;
    const event = eventAt(page.body, at);
    const entry = outcomesAt(event, frame.context).replacement;
    if (entry === null) {
        frame.statement(new Store(place, value));
        applyChanges(frame, eventAt(page.body, installation).changes);
        return;
    }
    const before = frame.replacement;
    const destination = frame.replacementPlace;
    const plan = rowAt(page.cleanup.entries, entry.position);
    const start = plan.start;
    let direct = false;
    if (is<StepRef>(start) && rowCount(plan.sample) === 0 && rowCount(plan.changes) === 0) {
        const step = rowAt(rowAt(page.cleanup.generals, start.plan.position).steps, start.position);
        direct = is<Action>(step) && is<Install>(step.work) && rowCount(step.before) === 0;
    }
    if (direct) frame.replacement = value;
    else {
        const saved = frame.fresh();
        frame.statement(new Hold(saved, value));
        frame.replacement = frame.tree.read(saved);
    }
    frame.replacementPlace = place;
    entryBlock(frame, page, entry);
    frame.replacement = before;
    frame.replacementPlace = destination;
}

export function install(frame: mut<Frame>, page: Source, work: InstallValue): void {
    const current = frame.replacementPlace;
    const destination = current === null ? location(frame, page, work.destination) : current;
    const source = work.source;
    const prepared = frame.replacement;
    const value =
        prepared !== null
            ? prepared
            : is<BindingRef>(source)
              ? frame.local(source)
              : constant(frame.tree, new Forms(page.program, page.layout), source);
    if (value === null) throw new Error("Missing Rust installation source");
    frame.statement(new Store(destination, value));
    applyChanges(frame, eventAt(page.body, work.at).changes);
}
