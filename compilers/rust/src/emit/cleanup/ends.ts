import type { EndFailure } from "../../tree/statement.js";
import type { CleanupInput } from "./entries.js";
import type { Source } from "../frame/source.js";
import { type uint32, is } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { EndValue, EndRange, EndOffer } from "@program/targets/control/cleanup";
import { Truth, Negated } from "../../tree/expression.js";
import { End as EndCall, Destroy, Branch, Assign } from "../../tree/statement.js";
import { BindingRef } from "@core/bodies/structure";
import { location } from "../expressions/places.js";

import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { End } from "@program/targets/control/cleanup";
import type { Change } from "@program/targets/control/events";
import type { List } from "@platform/list";
import type { SourceSite } from "@program/rows/program";

export function writeEnd(frame: mut<Frame>, page: Source, end: End, failed: EndFailure, input: CleanupInput): void {
    if (is<EndValue>(end)) {
        const child = input;
        const root = end.value.root;
        if (
            is<BindingRef>(child) &&
            is<BindingRef>(root) &&
            root.position === child.position &&
            rowCount(end.value.path) === 0
        ) {
            frame.statement(new EndCall(null, failed, false));
            return;
        }
        const value = location(frame, page, end.value);
        const executor = page.layout.releaseExecutor(end.type) !== null;
        if (page.layout.drops(page.program, end.type) && failed === null) {
            frame.statement(new Destroy(value, true, executor));
        } else {
            const action = new EndCall(value, failed, executor);
            frame.statement(action);
        }
    } else if (is<EndOffer>(end)) {
        const action = new EndCall(null, failed, false);
        frame.statement(action);
    } else if (is<EndRange>(end)) {
        const value = frame.local(end.source);
        const executor = page.layout.releaseExecutor(end.element) !== null;
        const action = new EndCall(value, failed, executor);
        frame.statement(action);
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
            const test = frame.tree.read(key);
            frame.begin();
            frame.statement(new Assign(target, value));
            const no = frame.end();
            frame.begin();
            const yes = frame.end();
            frame.statement(new Branch(test, yes, no));
        }
    }
}
