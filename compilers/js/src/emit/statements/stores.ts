import { signalReplacement as replacement } from "@program/targets/control/bodies";
import { explicitWork, nativeStep } from "../cleanup/groups.js";
import { writeSignal, complete } from "../cleanup/entries.js";
import { is, type mut, type uint32 } from "@platform/core";
import { Store, type Update } from "@core/bodies/statements";
import type { Point } from "@core/bodies/structure";
import { InstallValue } from "@program/targets/control/cleanup";
import type { Use } from "@program/targets/control/events";
import type { Block } from "../../tree/block.js";
import { Assign } from "../../tree/expression.js";
import { eventAt } from "../frame/events.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { type Address, Stored } from "../frame/address.js";
import { content, held } from "../values/place.js";

export function replace(
    frame: mut<Frame>,
    source: Source,
    node: Store<Use> | Update<Use>,
    destination: Address,
    value: Stored,
): void {
    const before = is<Store<Use>>(node) ? node.replace : node.replace;
    const after = is<Store<Use>>(node) ? node.install : node.install;
    const event = eventAt(source.body, before);
    // The right operand is observed even if ending the old owner subsequently fails.
    const simple = !explicitWork(frame, source, event, replacement);
    const prepared = simple ? value : held(frame, value);
    const assignment = install(frame, source, destination, prepared, after);
    if (!simple) {
        writeSignal(frame, source, event, replacement, assignment);
        return;
    }
    nativeStep(frame, source, event, replacement);
    for (let i: uint32 = 0; i < assignment.count; i += 1) {
        const item = frame.link.tree.identity(assignment, i);
        frame.include(item);
    }
}

export function install(
    frame: mut<Frame>,
    source: Source,
    destination: Address,
    value: Stored,
    action: Point | InstallValue,
): Block {
    const at = is<InstallValue>(action) ? action.at : action;
    frame.enter();
    const target = content(frame.link.tree, destination);
    const write = frame.link.tree.addExpression(new Assign(target, value.value));
    frame.effect(write);
    const companion = destination.companion;
    const key = value.key;
    if (companion !== null && key !== null) {
        const installKey = frame.link.tree.addExpression(new Assign(companion, key));
        frame.effect(installKey);
    }
    complete(frame, source, at);
    const items = frame.leave();
    return frame.link.tree.block(items);
}
