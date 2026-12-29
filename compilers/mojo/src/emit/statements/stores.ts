import { type ImplicitlyCopyable, type uint32, is, type borrow, Error, type mut } from "@platform/core";
import { runtimeFillplace } from "../../runtime/catalog.js";
import { runtimeCall2 } from "../adapters/apply.js";
import { followed, movedOut } from "../slots/moved.js";
import { BindingRef, type Point } from "@core/bodies/structure";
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

export class Installation implements ImplicitlyCopyable {
    readonly place: ExpressionId;
    readonly value: ExpressionId;
    readonly pointer: uint32 | null;
    readonly empty: boolean;
    constructor(place: ExpressionId, value: ExpressionId, pointer: uint32 | null, empty: boolean) {
        this.place = place;
        this.value = value;
        this.pointer = pointer;
        this.empty = empty;
    }
}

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
        const work: borrow<InstallValue | null> = rowAt(reading.cleanup.entries, entry.position).install;
        let given = value;
        let empty = false;
        let pointer: uint32 | null = null;
        if (work !== null) {
            const root = work.destination.root;
            if (
                is<BindingRef>(root) &&
                rowCount(work.destination.path) === 1 &&
                is<Deref>(rowAt(work.destination.path, 0))
            ) {
                pointer = root.position;
            }
            const input = work.source;
            if (is<BindingRef>(input)) {
                const type = reading.body.binding(input).type;
                if (reading.body.binding(input).mode.owned() && frame.link.layout.releasing.has(type)) {
                    const incoming = followed(frame.link.tree, value) ? value : frame.temporary(value, false);
                    given = movedOut(frame.link, type, incoming);
                    empty = true;
                }
            }
        }
        const installation = new Installation(place, given, pointer, empty);
        entryBlock(reading, frame, entry, installation);
        return true;
    }
    frame.statement(new Assign(place, value));
    return false;
}

export function install(
    reading: Reading,
    frame: mut<Frame>,
    work: InstallValue,
    installation: Installation | null,
): void {
    if (installation === null) {
        throw new Error("Install outside its selected replacement");
    }
    const target = installation.place;
    const given = installation.value;
    if (installation.empty) {
        const fill = runtimeCall2(frame.link, runtimeFillplace, target, given);
        frame.statement(new Evaluate(fill, true));
    } else {
        frame.statement(new Assign(target, given));
    }
    complete(reading, frame, work.at);
}
