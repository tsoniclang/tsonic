import type { Reading } from "../frame/source.js";
import { BindingRef, type Point } from "@core/bodies/structure";
import { is, type mut } from "@platform/core";
import { Assign } from "../../tree/statement.js";
import { applyChanges } from "../cleanup/ends.js";
import { entryBlock } from "../cleanup/entries.js";
import { location } from "../expressions/places.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import { movedOut } from "../slots/moved.js";
import { constantOperand } from "../values/constant.js";
import { complete } from "./exits.js";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { InstallValue } from "@program/targets/control/cleanup";

export function replace(
    reading: Reading,
    frame: mut<Frame>,
    at: Point,
    place: ExpressionId,
    value: ExpressionId,
): boolean {
    const event = eventAt(reading.body, at);
    const entry = outcomesAt(event, frame.context).replacement;
    applyChanges(frame, event.changes);
    if (entry !== null) {
        entryBlock(reading, frame, entry);
        return true;
    }
    frame.statement(new Assign(place, value));
    return false;
}

export function install(reading: Reading, frame: mut<Frame>, work: InstallValue): void {
    const target = location(reading, frame, work.destination);
    const source = work.source;
    if (is<BindingRef>(source)) {
        const value = frame.local(source);
        const type = reading.body.binding(source).type;
        const given = movedOut(frame.link, type, value);
        frame.statement(new Assign(target, given));
    } else {
        const value = constantOperand(frame.link, reading.program, source);
        frame.statement(new Assign(target, value));
    }
    complete(reading, frame, work.at);
}
