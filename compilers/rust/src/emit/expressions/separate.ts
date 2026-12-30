import { type Event, FieldPath } from "@program/targets/control/events";
import { ConstructorBody } from "@program/targets/control/bodies";
import { BindingRef } from "@core/bodies/structure";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { Hold } from "../../tree/statement.js";
import { Forms } from "../types/typing.js";
import { fieldPlace } from "../values/storage.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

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
        if (frame.separated.find(root.position, step.index) !== null) {
            continue;
        }
        const form = page.body.form;
        const building = !frame.assembled && is<ConstructorBody>(form) && form.receiver.position === root.position;
        if (building || frame.tree.bindings.at(frame.name(root)).manual) {
            throw new Error("A separated field needs a holder with a direct Rust local");
        }
        if (frame.pendingChange(root)) {
            if (given === null) {
                throw new Error("A separated field follows a change that has no statement of its own");
            }
            const saved = frame.fresh();
            frame.statement(new Hold(saved, given));
            given = frame.tree.read(saved);
        }
        const forms = new Forms(page.program, page.layout);
        const holder = frame.local(root);
        const field = fieldPlace(frame.tree, forms, holder, page.body.binding(root).type, step.index);
        const name = frame.separateField(root, step.index);
        frame.statement(new Hold(name, field));
    }
    return given;
}
