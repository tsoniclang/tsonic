import { handled } from "../frame/events.js";
import { signalReplacement, writtenSignal } from "@program/targets/control/bodies";
import { proceed } from "../statements/exits.js";
import type { Location } from "@program/targets/control/events";
import type { borrow } from "@platform/core";
import { FinalizeAt, Deref, type Event } from "@program/targets/control/events";
import { Type } from "../../tree/type.js";
import { smallLiteral } from "../../tree/literal.js";
import { IdList } from "@base/identity/list";
import { Part, Load, Optional, PendingPart, Excluded, type Expression } from "../../tree/expression.js";
import { Prepared } from "../cleanup/entries.js";
import { rowAt, rowCount } from "@platform/list";
import { Action, Install, StepRef } from "@program/targets/control/cleanup";
import type { Source } from "../frame/source.js";
import type { Store as WrittenStore, Update as WrittenUpdate } from "@core/bodies/statements";
import type { Use } from "@program/targets/control/events";
import { BindingRef } from "@core/bodies/structure";
import { is, Error, type uint32 } from "@platform/core";
import { eventAt, outcomesAt } from "../frame/events.js";
import { entryBlock } from "../cleanup/entries.js";
import { location } from "../expressions/places.js";
import { Forms } from "../types/typing.js";
import { constant } from "../values/constant.js";
import { Store, Hold, Match, MatchArm, Evaluate } from "../../tree/statement.js";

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
    const selected: borrow<Location | null> = is<WrittenStore<Use>>(node) ? node.place.place : node.place.place;
    const root = selected === null ? null : selected.root;
    const written = is<BindingRef>(root) ? root : null;
    if (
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
        let store = new Store(destination, installed);
        store.authored = written === null ? null : frame.name(written);
        frame.statement(store);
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
    if (!direct) {
        const saved = frame.fresh();
        frame.statement(new Hold(saved, installed));
        staged = frame.tree.read(saved);
    }
    let slot: BindingRef | null = null;
    if (selected !== null && rowCount(selected.path) === 1 && is<Deref>(rowAt(selected.path, 0))) {
        if (written !== null && rowAt(frame.storage, written.position).vacant) {
            slot = written;
        }
    }
    const input = new Prepared(destination, staged, slot, written);
    if (frame.context !== null && splitReplacement(frame, page, event, input)) {
        return;
    }
    entryBlock(frame, page, entry, input);
    handled(frame, page, event, signalReplacement, writtenSignal);
}

export function install(frame: mut<Frame>, page: Source, work: InstallValue, prepared: Prepared | null): void {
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
    const slot = prepared === null ? null : prepared.slot;
    if (slot === null) {
        let store = new Store(destination, value);
        const written = prepared === null ? null : prepared.written;
        store.authored = written === null ? null : frame.name(written);
        frame.statement(store);
    } else {
        const owner = frame.local(slot);
        const target = frame.expression(new Load(owner, true));
        const occupied = frame.expression(new Optional(value));
        frame.statement(new Store(target, occupied));
    }
    proceed(frame, page, work.at);
}

function splitReplacement(frame: mut<Frame>, page: Source, event: Event, input: Prepared): boolean {
    const active = frame.context;
    if (active === null) {
        return false;
    }
    const groups = page.cleanup.nativeGroups(event);
    if (rowCount(groups) < 2) {
        return false;
    }
    frame.usesPending = true;
    let arms = new IdList<MatchArm>();
    const limit = rowCount(frame.routes);
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        const group = rowAt(groups, i);
        let keys = new IdList<Expression>();
        for (let j: uint32 = 0; j < rowCount(group.indices); j += 1) {
            const row = event.at(rowAt(group.indices, j));
            const entry = rowAt(row.context.waiting, 0).entry;
            for (let k: uint32 = 0; k < limit; k += 1) {
                const route = rowAt(frame.routes, k);
                if (route.entry.body.position === active.body.position && route.entry.context === entry) {
                    const number = route.resume.number;
                    const key = smallLiteral(new Type("u32", null, null, null), number);
                    keys.append(frame.expression(key));
                }
            }
        }
        if (keys.count() === 0) {
            continue;
        }
        const selected = event.at(group.representative);
        const replacement = selected.replacement;
        if (replacement === null) {
            throw new Error("Missing waiting replacement");
        }
        frame.context = new FinalizeAt(active.body, rowAt(selected.context.waiting, 0).entry);
        frame.begin();
        entryBlock(frame, page, replacement, input);
        frame.emission.handle(event, group, signalReplacement, writtenSignal);
        const body = frame.end();
        frame.context = active;
        const patterns = frame.tree.expressions.run(keys);
        arms.append(frame.tree.arms.add(new MatchArm(patterns, body)));
    }
    frame.begin();
    const impossible = frame.expression(new Excluded());
    frame.statement(new Evaluate(impossible));
    const miss = frame.end();
    const tag = frame.expression(new PendingPart(active.body.position, false));
    const choices = frame.tree.arms.run(arms);
    frame.statement(new Match(tag, choices, miss));
    return true;
}
