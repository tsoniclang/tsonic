import { runtimeFillplace } from "../../runtime/catalog.js";
import { runtimeCall2 } from "../adapters/apply.js";
import { followed, movedOut } from "../slots/moved.js";
import { BindingRef, type Point } from "@core/bodies/structure";
import { is, type borrow, Error, type mut } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { Deref } from "@program/targets/control/events";
import { Evaluate, Assign } from "../../tree/statement.js";
import type { Reading } from "../frame/source.js";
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
        const previousPointer = frame.installPointer;
        const previousEmpty = frame.installEmpty;
        const work: borrow<InstallValue | null> = rowAt(reading.cleanup.entries, entry.position).install;
        frame.installPlace = place;
        frame.installValue = value;
        frame.installPointer = null;
        frame.installEmpty = false;
        if (work !== null) {
            const root = work.destination.root;
            if (
                is<BindingRef>(root) &&
                rowCount(work.destination.path) === 1 &&
                is<Deref>(rowAt(work.destination.path, 0))
            ) {
                frame.installPointer = root.position;
            }
            const input = work.source;
            if (is<BindingRef>(input)) {
                const type = reading.body.binding(input).type;
                if (frame.link.layout.releasing.has(type)) {
                    const incoming = followed(frame.link.tree, value) ? value : frame.temporary(value, false);
                    const given = movedOut(frame.link, type, incoming);
                    frame.installValue = given;
                    frame.installEmpty = true;
                }
            }
        }
        entryBlock(reading, frame, entry);
        frame.installPlace = previousPlace;
        frame.installValue = previousValue;
        frame.installPointer = previousPointer;
        frame.installEmpty = previousEmpty;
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
    if (frame.installEmpty) {
        const fill = runtimeCall2(frame.link, runtimeFillplace, target, given);
        frame.statement(new Evaluate(fill, true));
    } else {
        frame.statement(new Assign(target, given));
    }
    complete(reading, frame, work.at);
}
