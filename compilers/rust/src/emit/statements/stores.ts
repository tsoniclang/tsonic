import { eventAt, handled, outcomesAt } from "../frame/events.js";
import { signalReplacement, writtenSignal } from "@program/targets/control/bodies";
import { proceed, splitSignal } from "./exits.js";
import type { ItemDelivery, Location, Suspension, Use } from "@program/targets/control/events";
import { Error, type borrow, is, type mut, type uint32 } from "@platform/core";
import { Optional, Part, Variable, type Grown } from "../../tree/expression.js";
import { Prepared, entryBlock, onlyInstalls } from "../cleanup/entries.js";
import { rowCount } from "@platform/list";
import { type InstallValue } from "@program/targets/control/cleanup";
import type { Source } from "../frame/source.js";
import {
    Branch,
    Choose,
    Loop,
    Protected,
    type StatementKind,
    Traversal,
    type Store as WrittenStore,
    type Update as WrittenUpdate,
} from "@core/bodies/statements";
import { BindingRef } from "@core/bodies/structure";
import { location, markPlace } from "../expressions/places.js";
import { separate } from "../expressions/separate.js";
import { Forms } from "../types/typing.js";
import { constant } from "../values/constant.js";
import { Evaluate, Hold, Store } from "../../tree/statement.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import { writeStored } from "../values/storage.js";

// Whether parts of the statement run on some paths only.
export function divides(node: StatementKind<Use, Suspension, ItemDelivery>): boolean {
    return is<Branch<Use> | Choose<Use> | Loop<Use> | Traversal<Use, Suspension, ItemDelivery> | Protected>(node);
}

// A bare same-home transfer has no native store. Its installation
// event is still consumed, including when it belongs to a general plan.
function sameHome(frame: Frame, place: ExpressionId, value: ExpressionId): boolean {
    const left = frame.tree.expressionAt(place);
    const right = frame.tree.expressionAt(value);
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
    const early = separate(frame, page, event, given) ?? given;
    // The write itself can belong to the installation, and the fields leave their holder before it.
    const ready = separate(frame, page, eventAt(page.body, installation), early) ?? early;
    const value = writeStored(frame.tree, place, ready);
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
    const field = frame.tree.expressionAt(place);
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
        storedWhole(frame, selected);
        proceed(frame, page, installation);
        return;
    }
    let staged = installed;
    if (!onlyInstalls(page, entry) && !unchanged) {
        const saved = frame.fresh();
        frame.statement(new Hold(saved, installed));
        staged = frame.tree.read(saved);
    }
    const depth: uint32 = selected === null ? 0 : rowCount(selected.path);
    const input = new Prepared(destination, staged, depth, written);
    if (splitSignal(frame, page, event, signalReplacement, input)) {
        storedWhole(frame, selected);
        return;
    }
    entryBlock(frame, page, entry, input);
    storedWhole(frame, selected);
    handled(frame, page, event, signalReplacement, writtenSignal);
}

// A new holder has all of its fields again.
function storedWhole(frame: mut<Frame>, place: Location | null): void {
    if (place !== null && rowCount(place.path) === 0 && is<BindingRef>(place.root)) {
        frame.separated.hide(place.root.position);
    }
}

// The place keeps its content, and the calls append the rest of the value.
export function extendPlace(
    frame: mut<Frame>,
    page: Source,
    node: WrittenStore<Use>,
    place: ExpressionId,
    value: Grown,
): void {
    const selected: borrow<Location | null> = node.place.place;
    if (selected !== null) {
        markPlace(frame, page, selected, true);
    }
    const event = eventAt(page.body, node.replace);
    separate(frame, page, event, null);
    separate(frame, page, eventAt(page.body, node.install), null);
    for (let i: uint32 = 0; i < value.calls.count; i += 1) {
        const call = frame.tree.expressions.item(value.calls, i);
        frame.statement(new Evaluate(call));
    }
    const entry = outcomesAt(page.body, event, frame.context).replacement;
    if (entry === null) {
        proceed(frame, page, node.install);
        return;
    }
    let input = new Prepared(place, place, 0, null);
    input.installed = true;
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
