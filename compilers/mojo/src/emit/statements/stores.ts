import { If, Evaluate, Assign } from "../../tree/statement.js";
import type { Block } from "../../tree/block.js";
import { inGroup } from "../values/guard.js";
import { ActiveRow, type Frame } from "../frame/frame.js";
import { Store, type Update } from "@core/bodies/statements";
import { type Use, type Location, Deref } from "@program/targets/control/events";
import { method1, type ExpressionId } from "../frame/expression.js";
import { type ImplicitlyCopyable, type uint32, is, type borrow, Error, type mut } from "@platform/core";
import { runtimeFillplace } from "../../runtime/catalog.js";
import { runtimeCall2 } from "../adapters/apply.js";
import { followed, movedOut } from "../slots/moved.js";
import { BindingRef } from "@core/bodies/structure";
import { rowAt, rowCount } from "@platform/list";
import type { Reading } from "../frame/source.js";
import { entryBlock } from "../cleanup/entries.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import { complete } from "./exits.js";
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
    node: Store<Use> | Update<Use>,
    place: ExpressionId,
    value: ExpressionId,
): boolean {
    const count = rowCount(frame.nativeRoutes);
    if (count === 0) {
        return replaceAt(reading, frame, node, place, value);
    }
    const at = is<Store<Use>>(node) ? node.replace : node.replace;
    const event = eventAt(reading.body, at);
    const groups = reading.cleanup.nativeGroups(event);
    if (rowCount(groups) < 2) {
        return replaceAt(reading, frame, node, place, value);
    }
    const selector = rowAt(frame.nativeRoutes, count - 1).selector;
    const outer = frame.context;
    let rest: Block | null = null;
    for (let n = rowCount(groups); n > 0; n -= 1) {
        const group = rowAt(groups, n - 1);
        frame.context = new ActiveRow(at, group.representative);
        frame.begin();
        if (!replaceAt(reading, frame, node, place, value)) {
            const installAt = is<Store<Use>>(node) ? node.install : node.install;
            complete(reading, frame, installAt);
        }
        const branch = frame.end();
        frame.context = outer;
        if (rest === null) {
            rest = branch;
        } else {
            const test = inGroup(frame, event, group, selector);
            const choice = new If(test, branch, rest);
            if (n === 1) {
                frame.statement(choice);
            } else {
                frame.begin();
                frame.statement(choice);
                rest = frame.end();
            }
        }
    }
    return true;
}
function replaceAt(
    reading: Reading,
    frame: mut<Frame>,
    node: Store<Use> | Update<Use>,
    place: ExpressionId,
    value: ExpressionId,
): boolean {
    const at = is<Store<Use>>(node) ? node.replace : node.replace;
    const event = eventAt(reading.body, at);
    const entry = outcomesAt(event, frame.contextAt(event)).replacement;
    if (entry !== null) {
        const work: borrow<InstallValue | null> = rowAt(reading.cleanup.entries, entry.position).install;
        let given = value;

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
            if (input === null) {
                given = frame.temporary(value, false);
            } else if (is<BindingRef>(input)) {
                const type = reading.body.binding(input).type;
                if (reading.body.binding(input).mode.owned() && frame.link.layout.releasing.has(type)) {
                    const incoming = followed(frame.link.tree, value) ? value : frame.temporary(value, false);
                    given = movedOut(frame.link, type, incoming);
                }
            }
        }
        const installation = new Installation(place, given, pointer, false);
        entryBlock(reading, frame, entry, installation);
        return true;
    }
    if (is<Store<Use>>(node) && node.previous === null && node.condition === null && node.place.save === null) {
        const direct: borrow<Location | null> = node.place.place;
        if (direct !== null && rowCount(direct.path) === 0) {
            const root = direct.root;
            if (is<BindingRef>(root) && frame.kept(root)) {
                const binding = reading.body.binding(root);
                if (binding.mode.owned() && !binding.storage.sharedCell) {
                    const home = frame.home(root);
                    const fill = method1(frame.link.tree, home, "fill", value);
                    frame.statement(new Evaluate(fill, true));
                    return false;
                }
            }
        }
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
