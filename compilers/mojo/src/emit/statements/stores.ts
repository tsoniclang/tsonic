import type { Reading } from "../frame/source.js";
import type { Point } from "@core/bodies/structure";
import { Error, type mut } from "@platform/core";
import { Assign } from "../../tree/statement.js";
import { applyChanges } from "../cleanup/ends.js";
import { entryBlock } from "../cleanup/entries.js";
import { eventAt, outcomesAt } from "../frame/events.js";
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
        const previousPlace = frame.installPlace;
        const previousValue = frame.installValue;
        frame.installPlace = place;
        frame.installValue = value;
        entryBlock(reading, frame, entry);
        frame.installPlace = previousPlace;
        frame.installValue = previousValue;
        return true;
    }
    frame.statement(new Assign(place, value));
    return false;
}

export function install(reading: Reading, frame: mut<Frame>, work: InstallValue): void {
    const target = frame.installPlace;
    const given = frame.installValue;
    if (target === null || given === null) {
        throw new Error("Install outside its selected replacement");
    }
    frame.statement(new Assign(target, given));
    complete(reading, frame, work.at);
}
