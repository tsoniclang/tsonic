import { Branch, Choose, Loop, Protected, Traversal } from "@core/bodies/statements";
import type { StatementKind, Store as WrittenStore, Update as WrittenUpdate } from "@core/bodies/statements";
import { BindingRef } from "@core/bodies/structure";
import { is } from "@platform/core";
import type { borrow, mut, uint32 } from "@platform/core";
import { rowCount } from "@platform/list";
import { signalReplacement, writtenSignal } from "@program/targets/control/bodies";
import type { ItemDelivery, Location, Suspension, Use } from "@program/targets/control/events";
import { proceed, entryBlock } from "../cleanup/entries.js";
import { Prepared, onlyInstalls } from "../cleanup/input.js";
import { markPlace, sameHome } from "../expressions/places.js";
import { separate } from "../expressions/separate.js";
import { eventAt, handled, outcomesAt } from "../frame/events.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { splitSignal } from "../cleanup/entries.js";
import { writeStored } from "../values/storage.js";
import { Optional, Part, Variable } from "../../tree/expression.js";
import type { Grown } from "../../tree/expression.js";
import { Evaluate, Hold, Store } from "../../tree/statement.js";

// Whether parts of the statement run on some paths only.
export function divides(node: StatementKind<Use, Suspension, ItemDelivery>): boolean {
    return is<Branch<Use> | Choose<Use> | Loop<Use> | Traversal<Use, Suspension, ItemDelivery> | Protected>(node);
}

// Only an unchanged read of the selected right-hand home has already finished before replacement.
function prepared(frame: Frame, node: WrittenStore<Use> | WrittenUpdate<Use>, id: ExpressionId): boolean {
    const saved = is<WrittenStore<Use>>(node) ? node.value.save : null;
    const value = frame.tree.expressionAt(id);
    if (saved === null || !is<Variable>(value) || !value.name.same(frame.name(saved)) || value.write || value.take) {
        return false;
    }
    const home = frame.tree.bindings.at(value.name);
    return !home.manual && !home.rebound && home.capture === null;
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
    const selected: borrow<Location | null> = is<WrittenStore<Use>>(node)
        ? page.body.place(node.place)
        : page.body.place(node.place);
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
    if (
        is<Part>(field) &&
        (!is<WrittenStore<Use>>(node) ||
            node.previous !== null ||
            !page.layout.bitwise(page.body.expression(node.place.expression).type))
    ) {
        frame.tree.retainPart(field.local);
    }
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
    if (!onlyInstalls(page, entry) && !unchanged && !prepared(frame, node, installed)) {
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
    const selected: borrow<Location | null> = page.body.place(node.place);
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
