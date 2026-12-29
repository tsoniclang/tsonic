import { type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Ordered, OrderedStart } from "@program/targets/control/cleanup";
import { Group, If } from "../../tree/statement.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { applyChanges, sampled, writeEnd } from "./ends.js";
import { Chain } from "./release.js";

// Nest only ends that can fail. The next failure supersedes the current error.
export function writeOrdered(frame: mut<Frame>, source: Source, order: Ordered, start: OrderedStart): void {
    let chain = new Chain();
    for (let i = start.index; i < rowCount(order.ends); i += 1) {
        const end = rowAt(order.ends, i);
        frame.enter();
        applyChanges(frame, end.before);
        writeEnd(frame, source, end.work, end.site);
        const items = frame.leave();
        const condition = end.condition;
        if (condition === null && items.count() === 1) {
            chain.include(items.at(0), end.fails);
        } else {
            const block = frame.link.tree.block(items);
            if (condition === null) {
                chain.add(frame.link.tree, new Group(null, block), end.fails);
            } else {
                const test = sampled(frame, condition);
                chain.add(frame.link.tree, new If(test, block, null), end.fails);
            }
        }
    }
    const ends = chain.finish(frame.link.tree);
    for (let i: uint32 = 0; i < ends.count(); i += 1) {
        frame.include(ends.at(i));
    }
}
