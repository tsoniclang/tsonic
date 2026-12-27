import type { Id } from "@base/identity/id";
import { ByFlag, type ActionId, IfReady, RunEnd, Select, type Release } from "@core/bodies/release";
import type { Slot, SlotId } from "@core/storage/slot";
import { Error, is, type mut } from "@platform/core";
import { runtimeTakefrom } from "../../runtime/catalog.js";
import { If } from "../../tree/statement.js";
import { runtimeCall } from "../adapters/apply.js";
import { endKnown } from "../types/environment.js";
import { ending } from "./ending.js";
import { type ExpressionId, member, method0, reference } from "../frame/expression.js";
import type { Flags } from "./flags.js";
import type { Frame } from "../frame/frame.js";
import { followed, movedOut } from "../slots/moved.js";
import { placeSpot } from "../values/place.js";
import type { Source } from "../frame/source.js";

function owner(frame: mut<Frame>, source: Source, step: Release): ExpressionId {
    const place = source.place(step.place);
    const root = place.root;
    if (place.steps.count === 0 && is<Id<Slot>>(root)) {
        const space = frame.space(root);
        if (space !== null) return method0(frame.link.tree, space, "take");
        const variable = frame.variable(root);
        return movedOut(frame.link, step.type, variable);
    }
    const spot = placeSpot(frame, source, step.place);
    const object = source.object;
    if (object !== null && is<Id<Slot>>(root) && root.same(object) && followed(frame.link.tree, spot.value)) return movedOut(frame.link, step.type, spot.value);
    return runtimeCall(frame.link, runtimeTakefrom, spot.value);
}

function release(frame: mut<Frame>, source: Source, flags: Flags, id: ActionId, step: Release): void {
    const condition = step.when;
    let guard: ExpressionId | null = null;
    let ready: ExpressionId | null = null;
    if (is<ByFlag>(condition)) guard = flags.value(condition.flag);
    if (is<IfReady>(condition)) {
        const home = frame.fields.frame;
        if (home === null) throw new Error("Expected an item home");
        const self = reference(frame.link.tree, home);
        const base = member(frame.link.tree, self, "base");
        ready = member(frame.link.tree, base, "value");
        guard = member(frame.link.tree, ready, "there");
    }
    if (guard !== null) frame.enter();
    flags.apply(frame, id);
    const value = ready === null ? owner(frame, source, step) : method0(frame.link.tree, ready, "take");
    const loop = frame.loop;
    const known = frame.link.layout.releasing.throws(step.type) ? source.code.end(step.place) : null;
    const call = known === null ? ending(frame.link, step.type, value, loop) : endKnown(frame.link, known, value, loop);
    frame.statement(call);
    if (guard !== null) {
        const body = frame.leave();
        const block = frame.link.tree.block(body);
        frame.statement(new If(guard, block, null));
    }
}

// endframe has discharged the outstanding child while reversing the waiter links.
function outstanding(source: Source, step: Release, child: SlotId | null): boolean {
    if (child === null) return false;
    const place = source.place(step.place);
    const slot = place.root;
    return is<Id<Slot>>(slot) && slot.same(child) && place.steps.count === 0;
}

export function actions(frame: mut<Frame>, source: Source, flags: Flags, first: ActionId | null, child: SlotId | null): void {
    let current = first;
    let pending = child;
    while (current !== null) {
        const id: ActionId = current;
        const action = source.code.action(id);
        const work = action.work;
        current = action.then;
        if (is<RunEnd>(work) && flags.projection.work(id)) {
            const step = source.code.release(work.step);
            if (!outstanding(source, step, pending)) release(frame, source, flags, id, step);
            else flags.apply(frame, id);
            pending = null;
            continue;
        }
        if (is<Select>(work) && flags.projection.work(id)) {
            const test = flags.value(work.flag);
            frame.enter();
            flags.apply(frame, id);
            actions(frame, source, flags, work.yes, pending);
            const yes = frame.leave();
            frame.enter();
            flags.apply(frame, id);
            actions(frame, source, flags, work.no, pending);
            const no = frame.leave();
            const firstBlock = frame.link.tree.block(yes);
            const secondBlock = frame.link.tree.block(no);
            frame.statement(new If(test, firstBlock, secondBlock));
            continue;
        }
        flags.apply(frame, id);
    }
}
