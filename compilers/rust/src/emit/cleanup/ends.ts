import { type uint32, is } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { EndValue, EndRange, EndOffer } from "@program/targets/control/cleanup";
import { Truth, Negated } from "../../tree/expression.js";
import { End as EndCall, Destroy, Branch, Assign } from "../../tree/statement.js";
import { location } from "../expressions/places.js";

import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { End } from "@program/targets/control/cleanup";
import type { Change } from "@program/targets/control/events";
import type { List } from "@platform/list";
import type { SourceSite } from "@program/rows/program";

export function writeEnd(frame: mut<Frame>, end: End, site: SourceSite): void {
    if (is<EndValue>(end)) {
        const value = location(frame, end.value);
        const executor = frame.link.layout.releaseExecutor(end.type) !== null;
        if (frame.link.layout.drops(frame.link.program, end.type) && frame.selectedFailure === null) {
            frame.statement(new Destroy(value, true, executor));
        } else frame.statement(new EndCall(value, frame.selectedFailure, frame.rememberFailure, executor));
    } else if (is<EndOffer>(end)) {
        frame.statement(new EndCall(null, frame.selectedFailure, frame.rememberFailure, false));
    } else if (is<EndRange>(end)) {
        const value = frame.local(end.source);
        const executor = frame.link.layout.releaseExecutor(end.element) !== null;
        frame.statement(new EndCall(value, frame.selectedFailure, frame.rememberFailure, executor));
    } else {
        const value = frame.local(end.binding);
        frame.statement(new Destroy(value, true, false));
    }
}

export function applyChanges(frame: mut<Frame>, changes: List<Change>): void {
    for (let i: uint32 = 0; i < rowCount(changes); i += 1) {
        const change = rowAt(changes, i);
        const target = frame.flag(change.guard);
        const value = frame.expression(new Truth(change.value));
        const except = change.unless;
        if (except === null) frame.statement(new Assign(target, value));
        else {
            const key = frame.flag(except);
            const test = frame.link.tree.read(key);
            frame.begin();
            frame.statement(new Assign(target, value));
            const no = frame.end();
            frame.begin();
            const yes = frame.end();
            frame.statement(new Branch(test, yes, no));
        }
    }
}
