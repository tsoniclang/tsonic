import type { Id } from "@base/identity/id";
import { ByFlag, type ActionId, IfReady, Lose, type Release } from "@core/bodies/release";
import { Value } from "@core/bodies/ways";
import type { Slot, SlotId } from "@core/storage/slot";
import { Error, is, type mut } from "@platform/core";
import { runtimeFinishround, runtimeTakefrom } from "../../runtime/catalog.js";
import { Evaluate, If, type Statement } from "../../tree/statement.js";
import { runtimeCall } from "../adapters/apply.js";
import { endKnown } from "../types/environment.js";
import { ending } from "./ending.js";
import { type ExpressionId, member, method0 } from "../frame/expression.js";
import type { Flags } from "./flags.js";
import type { Frame } from "../frame/frame.js";
import { whole } from "../slots/operand.js";
import { followed, movedOut } from "../slots/moved.js";
import { placeSpot } from "../values/place.js";
import type { Source } from "../frame/source.js";

function owner(frame: mut<Frame>, source: Source, step: Release): ExpressionId {
    const place = source.place(step.place);
    const root = place.root;
    if (place.steps.count === 0 && is<Id<Slot>>(root)) {
        const space = frame.space(root);
        if (space !== null) {
            return method0(frame.link.tree, space, "take");
        }
        const variable = frame.variable(root);
        return movedOut(frame.link, step.type, variable);
    }
    const spot = placeSpot(frame, source, step.place);
    const object = source.object;
    if (object !== null && is<Id<Slot>>(root) && root.same(object) && followed(frame.link.tree, spot.value)) {
        return movedOut(frame.link, step.type, spot.value);
    }
    return runtimeCall(frame.link, runtimeTakefrom, spot.value);
}

// A native no-op or a proved closure end cannot be the body of a Mojo try.
export function throwsNative(source: Source, step: Release | Lose): boolean {
    if (is<Lose>(step)) {
        const result = step.result;
        return (
            is<Value>(result) &&
            result.mode.owned() &&
            source.layout.releasing.throws(result.type) &&
            source.code.end(result.slot) === null
        );
    }
    return source.layout.releasing.throws(step.type) && source.code.end(step.place) === null;
}

// A plain end after an actual pause can reach the same exit as a path
// without the pause. Keep knows if that occupant still needs reclaiming.
function disposal(frame: mut<Frame>, source: Source, step: Release, ready: ExpressionId | null): Statement {
    const slot = source.place(step.place).root;
    if (is<Id<Slot>>(slot)) {
        const outcome = frame.endAt(slot);
        if (outcome !== null) {
            return new Evaluate(runtimeCall(frame.link, runtimeFinishround, outcome), true);
        }
    }
    if (ready === null && step.plain && !source.layout.releasing.requiresPlan(step.type)) {
        const place = source.place(step.place);
        const root = place.root;
        if (place.steps.count === 0 && is<Id<Slot>>(root)) {
            const keeper = frame.trackedSpace(root);
            if (keeper !== null) {
                return new Evaluate(method0(frame.link.tree, keeper, "empty"), true);
            }
        }
    }
    const value = ready === null ? owner(frame, source, step) : method0(frame.link.tree, ready, "take");
    const loop = frame.loop;
    const known = frame.link.layout.releasing.throws(step.type) ? source.code.end(step.place) : null;
    return known === null ? ending(frame.link, step.type, value, loop) : endKnown(frame.link, known, value, loop);
}

export function release(frame: mut<Frame>, source: Source, flags: Flags, id: ActionId, step: Release | Lose): void {
    if (is<Lose>(step)) {
        flags.apply(frame, id);
        const result = step.result;
        if (!is<Value>(result) || !result.mode.owned()) {
            return;
        }
        const value = whole(frame, source, result.slot);
        const known = frame.link.layout.releasing.throws(result.type) ? source.code.end(result.slot) : null;
        const loop = frame.loop;
        const call =
            known === null ? ending(frame.link, result.type, value, loop) : endKnown(frame.link, known, value, loop);
        return frame.statement(call);
    }
    const condition = step.when;
    let guard: ExpressionId | null = null;
    let ready: ExpressionId | null = null;
    if (is<ByFlag>(condition)) {
        guard = flags.value(condition.flag);
    }
    if (is<IfReady>(condition)) {
        const home = frame.fields.frame;
        if (home === null) {
            throw new Error("Expected an item home");
        }
        const base = member(frame.link.tree, home, "base");
        ready = member(frame.link.tree, base, "value");
        guard = method0(frame.link.tree, ready, "there");
    }
    if (guard !== null) {
        frame.enter();
    }
    flags.apply(frame, id);
    const call = disposal(frame, source, step, ready);
    frame.statement(call);
    if (guard !== null) {
        const body = frame.leave();
        const block = frame.link.tree.block(body);
        frame.statement(new If(guard, block, null));
    }
}

// endframe has discharged the outstanding child while reversing the waiter links.
export function outstanding(source: Source, step: Release, child: SlotId | null): boolean {
    if (child === null) {
        return false;
    }
    const place = source.place(step.place);
    const slot = place.root;
    return is<Id<Slot>>(slot) && slot.same(child) && place.steps.count === 0;
}
