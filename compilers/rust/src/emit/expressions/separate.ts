import { type Event, FieldPath } from "@program/targets/control/events";
import { ConstructorBody } from "@program/targets/control/bodies";
import { BindingRef, type Point, ProofOnly, type StatementRef } from "@core/bodies/structure";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import { IdList } from "@base/identity/list";
import type { Binding } from "../../tree/binding.js";
import { Method, Optional, type Expression } from "../../tree/expression.js";
import { Assign, Branch, Hold, Store } from "../../tree/statement.js";
import { ownerValue } from "./places.js";
import { Forms } from "../types/typing.js";
import { fieldPlace } from "../values/storage.js";
import { eventAt, testEdges } from "../frame/events.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

// All the fields of a conditional holder at this boundary share its presence test.
// Keep the original end guards. They may be sampled after the holder is emptied.
function separateOptional(frame: mut<Frame>, page: Source, event: Event, root: BindingRef): void {
    const type = page.body.binding(root).type;
    const forms = new Forms(page.program, page.layout);
    const prior = frame.fresh();
    let names = new IdList<Binding>();
    let values = new IdList<Expression>();
    for (let i: uint32 = 0; i < rowCount(event.separations); i += 1) {
        const place = rowAt(event.separations, i);
        const base = place.root;
        if (!is<BindingRef>(base) || base.position !== root.position) {
            continue;
        }
        const step = rowAt(place.path, 0);
        if (!is<FieldPath>(step) || (i >= event.releaseFrom && !page.layout.ends(step.type))) {
            continue;
        }
        if (frame.separated.find(root.position, step.index) !== null) {
            continue;
        }
        const name = frame.separateField(root, step.index);
        names.append(name);
        const object = frame.tree.read(prior);
        values.append(fieldPlace(frame.tree, forms, object, type, step.index));
    }
    const slot = frame.local(root);
    const present = frame.expression(new Method(slot, "is_some"));
    frame.begin();
    const holder = frame.name(root);
    const taken = ownerValue(frame, holder, true, false);
    frame.statement(new Hold(prior, taken));
    for (let i: uint32 = 0; i < names.count(); i += 1) {
        frame.statement(new Assign(names.at(i), values.at(i)));
    }
    const yes = frame.end();
    frame.begin();
    const no = frame.end();
    frame.statement(new Branch(present, yes, no));
    if (frame.separated.enclosing(holder)) {
        // A vacant arrival and a split arrival leave the same empty home.
        const vacant = frame.expression(new Optional(null));
        frame.statement(new Store(slot, vacant));
    }
}

// Declares the fields that leave their holder before this event. The value that is already formed for the event keeps its
// place in front of them when its own effect changes one of the holders.
export function separate(
    frame: mut<Frame>,
    page: Source,
    event: Event,
    value: ExpressionId | null,
): ExpressionId | null {
    let given = value;
    for (let i: uint32 = 0; i < rowCount(event.separations); i += 1) {
        const place = rowAt(event.separations, i);
        const root = place.root;
        const step = rowAt(place.path, 0);
        if (!is<BindingRef>(root) || !is<FieldPath>(step)) {
            throw new Error("A separated field needs a holder in this body");
        }
        if (i >= event.releaseFrom && !page.layout.ends(step.type)) {
            continue;
        }
        if (frame.separated.find(root.position, step.index) !== null) {
            continue;
        }
        const form = page.body.form;
        const building = !frame.assembled && is<ConstructorBody>(form) && form.receiver.position === root.position;
        if (building) {
            throw new Error("A separated field needs an assembled holder");
        }
        if (frame.pendingChange(root)) {
            if (given === null) {
                throw new Error("A separated field follows a change that has no statement of its own");
            }
            const saved = frame.fresh();
            frame.statement(new Hold(saved, given));
            given = frame.tree.read(saved);
        }
        if (frame.optionalSlot(root)) {
            separateOptional(frame, page, event, root);
            continue;
        }
        const forms = new Forms(page.program, page.layout);
        const holder = frame.local(root);
        const field = fieldPlace(frame.tree, forms, holder, page.body.binding(root).type, step.index);
        const name = frame.separateField(root, step.index);
        frame.statement(new Hold(name, field));
    }
    return given;
}

// A test decides after its value is formed, so the fields leave their holder between the value and the native choice.
export function tested(frame: mut<Frame>, page: Source, at: Point | null, value: ExpressionId): ExpressionId {
    if (at === null) {
        return value;
    }
    const event = eventAt(page.body, at);
    if (!event.reachable) {
        return value;
    }
    const given = separate(frame, page, event, value) ?? value;
    testEdges(frame, page, at);
    return given;
}

// The rounds of a loop share the fields that leave their holder before the first one.
export function separateRounds(frame: mut<Frame>, page: Source, loop: StatementRef): void {
    const events: borrow<List<Event>> = page.body.statement(loop).events;
    for (let i: uint32 = 0; i < rowCount(events); i += 1) {
        const event = rowAt(events, i);
        if (is<ProofOnly>(event.phase) && event.reachable) {
            separate(frame, page, event, null);
        }
    }
}
