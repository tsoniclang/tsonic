import { eventAt, handled, outcomesAt } from "../frame/events.js";
import { signalReplacement, writtenSignal } from "@program/targets/control/bodies";
import { proceed, splitSignal } from "./exits.js";
import type { Location, Use } from "@program/targets/control/events";
import { Error, type borrow, is, type mut, type uint32 } from "@platform/core";
import { Optional, Part, Variable } from "../../tree/expression.js";
import { Prepared, entryBlock } from "../cleanup/entries.js";
import { rowAt, rowCount } from "@platform/list";
import { Action, Install, type InstallValue, StepRef } from "@program/targets/control/cleanup";
import type { Source } from "../frame/source.js";
import type { Store as WrittenStore, Update as WrittenUpdate } from "@core/bodies/statements";
import { BindingRef } from "@core/bodies/structure";
import { location, markPlace } from "../expressions/places.js";
import { Forms } from "../types/typing.js";
import { constant } from "../values/constant.js";
import { Hold, Store } from "../../tree/statement.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import { writeStored } from "../values/storage.js";

// A bare same-home transfer has no native store. Its installation
// event is still consumed, including when it belongs to a general plan.
function sameHome(frame: Frame, place: ExpressionId, value: ExpressionId): boolean {
    const left = frame.tree.expressions.at(place);
    const right = frame.tree.expressions.at(value);
    if (!is<Variable>(left) || !is<Variable>(right) || left.name.position !== right.name.position) {
        return false;
    }
    const binding = frame.tree.bindings.at(left.name);
    return !binding.manual && binding.capture === null && !right.take && !right.write;
}

export function replace(
    frame: mut<Frame>,
    page: Source,
    node: WrittenStore<Use> | WrittenUpdate<Use>,
    place: ExpressionId,
    given: ExpressionId,
): void {
    const at = is<WrittenStore<Use>>(node) ? node.replace : node.replace;
    const installation = is<WrittenStore<Use>>(node) ? node.install : node.install;
    const event = eventAt(page.body, at);
    const value = writeStored(frame.tree, place, given);
    const selected: borrow<Location | null> = is<WrittenStore<Use>>(node) ? node.place.place : node.place.place;
    const root = selected === null ? null : selected.root;
    const written = is<BindingRef>(root) ? root : null;
    const unchanged = sameHome(frame, place, value);
    if (selected !== null) {
        markPlace(frame, page, selected, false);
    }
    if (
        !unchanged &&
        written !== null &&
        selected !== null &&
        rowCount(selected.path) === 0 &&
        eventAt(page.body, installation).priorWrite
    ) {
        const name = frame.name(written);
        frame.tree.markWrite(name);
    }
    const field = frame.tree.expressions.at(place);
    if (is<Part>(field) && !field.whole && eventAt(page.body, installation).priorWrite) {
        frame.tree.markWrite(field.local);
    }
    const occupied =
        selected !== null &&
        rowCount(selected.path) === 0 &&
        written !== null &&
        frame.tree.bindings.at(frame.name(written)).manual;
    const destination = occupied && written !== null ? frame.local(written) : place;
    const installed = occupied ? frame.expression(new Optional(value)) : value;
    const entry = outcomesAt(page.body, event, frame.context).replacement;
    if (entry === null) {
        if (!unchanged) {
            let store = new Store(destination, installed);
            store.authored = written === null ? null : frame.name(written);
            frame.statement(store);
        }
        proceed(frame, page, installation);
        return;
    }
    const plan = rowAt(page.cleanup.entries, entry.position);
    const start = plan.start;
    let direct = false;
    if (is<StepRef>(start) && rowCount(plan.sample) === 0 && rowCount(plan.changes) === 0) {
        const step = rowAt(rowAt(page.cleanup.generals, start.plan.position).steps, start.position);
        direct = is<Action>(step) && is<Install>(step.work) && rowCount(step.before) === 0;
    }
    let staged = installed;
    if (!direct && !unchanged) {
        const saved = frame.fresh();
        frame.statement(new Hold(saved, installed));
        staged = frame.tree.read(saved);
    }
    const depth: uint32 = selected === null ? 0 : rowCount(selected.path);
    const input = new Prepared(destination, staged, depth, written);
    if (splitSignal(frame, page, event, signalReplacement, input)) {
        return;
    }
    entryBlock(frame, page, entry, input);
    handled(frame, page, event, signalReplacement, writtenSignal);
}

export function install(frame: mut<Frame>, page: Source, work: InstallValue, prepared: Prepared | null): void {
    if (prepared !== null && prepared.installed) {
        proceed(frame, page, work.at);
        return;
    }
    const destination = prepared === null ? location(frame, page, work.destination) : prepared.place;
    const source = work.source;
    const value =
        prepared !== null
            ? prepared.value
            : source === null
              ? null
              : is<BindingRef>(source)
                ? frame.local(source)
                : constant(frame.tree, new Forms(page.program, page.layout), source);
    if (value === null) {
        throw new Error("Missing Rust installation source");
    }
    if (!sameHome(frame, destination, value)) {
        let store = new Store(destination, value);
        const written = prepared === null ? null : prepared.written;
        store.authored = written === null ? null : frame.name(written);
        frame.statement(store);
    }
    proceed(frame, page, work.at);
}
