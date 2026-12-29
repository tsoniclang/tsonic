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
    at: Point,
    place: ExpressionId,
    value: ExpressionId,
    installation: Point,
): void {
    const event = eventAt(frame.body, at);
    const entry = outcomesAt(event, frame.context).replacement;
    if (entry === null) {
        frame.statement(new Store(place, value));
        applyChanges(frame, eventAt(frame.body, installation).changes);
        return;
    }
    const before = frame.replacement;
    const destination = frame.replacementPlace;
    const saved = frame.fresh();
    frame.statement(new Hold(saved, value));
    frame.replacement = frame.link.tree.read(saved);
    frame.replacementPlace = place;
    entryBlock(frame, entry);
    frame.replacement = before;
    frame.replacementPlace = destination;
}

export function install(frame: mut<Frame>, work: InstallValue): void {
    const current = frame.replacementPlace;
    const destination = current === null ? location(frame, work.destination) : current;
    const source = work.source;
    const prepared = frame.replacement;
    const value =
        prepared !== null
            ? prepared
            : is<BindingRef>(source)
              ? frame.local(source)
              : constant(frame.link.tree, new Forms(frame.link.program, frame.link.layout), source);
    if (value === null) throw new Error("Missing Rust installation source");
    frame.statement(new Store(destination, value));
    applyChanges(frame, eventAt(frame.body, work.at).changes);
}
