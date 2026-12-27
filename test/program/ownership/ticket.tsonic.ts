import { Id } from "../../../src/base/identity/id.js";
import { resultOf, returnedTo } from "../../../src/core/bodies/inputs.js";
import { suspends } from "../../../src/core/bodies/walk.js";
import { below, through } from "../../../src/core/operations/compute.js";
import { Advance, Element, Entry, Produce, Scalar } from "../../../src/core/operations/control.js";
import { Block } from "../../../src/core/storage/block.js";
import type { Slot } from "../../../src/core/storage/slot.js";
import { Action, always, type FlagChange, Release, RunEnd } from "../../../src/core/bodies/release.js";
import { Facts, releaseFailureOnly } from "../../../src/core/bodies/verified.js";
import { Caller, CallerError, FailedEnd, Possible, Raising, Returning, Route, Start, Void } from "../../../src/core/bodies/ways.js";
import { rootScope } from "../../../src/core/storage/marks.js";
import type { Place } from "../../../src/core/storage/place.js";
import { Run } from "../../../src/core/storage/run.js";
import type { TypeRow } from "../../../src/types/rows/type-rows.js";
import { is, type uint32 } from "../../../src/platform/core.js";

function request(step: Advance, waits: boolean, restores: boolean): boolean {
    const output = resultOf(step);
    if (output === null || output.position !== 4 || suspends(step) !== waits) return false;
    const source = returnedTo(step);
    if (source === null) return !restores;
    return restores && source.position === 2;
}

export function traversalForms(): boolean {
    const source = new Id<Slot>(2);
    const item = new Id<Slot>(4);
    const end = new Block(8, 1);
    return request(new Advance(source, new Element(item), end), false, false)
        && request(new Advance(source, new Entry(item), end), false, false)
        && request(new Advance(source, new Scalar(item), end), false, false)
        && request(new Advance(source, new Produce(item, false), end), false, true)
        && request(new Advance(source, new Produce(item, true), end), true, true);
}

export function boundaryForms(): boolean {
    const top: uint32 = 0xffff_ffff;
    return !below.permits(0, 0) && through.permits(0, 0)
        && below.permits(2, 3) && through.permits(2, 3)
        && !below.permits(4, 3) && !through.permits(4, 3)
        && !below.permits(top, top) && through.permits(top, top);
}

// A failed end diverts the return to the saved error. Its own start records the same route.
export function cleanupForms(): boolean {
    let facts = new Facts(releaseFailureOnly);
    const error = new Id<Slot>(3);
    const failed = facts.routes.add(new Route(new Raising(error), null, new CallerError(error)));
    const release = facts.releases.add(new Release(new Id<Place>(0), new Id<TypeRow>(0), always, false));
    const work = new RunEnd(release);
    const action = facts.actions.add(new Action(rootScope(), work, null, new Possible(failed), new Run<FlagChange>(0, 0)));
    const result = new Void();
    const ordinary = facts.routes.add(new Route(new Returning(result), action, new Caller(result)));
    const start = facts.starts.add(new Start(new FailedEnd(action), null, null));
    facts.answers.append(new Possible(failed));
    const normal = facts.routes.at(ordinary);
    if (!is<Returning>(normal.reason) || !is<Caller>(normal.to)) return false;
    const first = normal.first;
    if (first === null) return false;
    const failure = facts.actions.at(first).failure;
    const answer = facts.answers.at(start);
    if (!is<Possible>(failure) || !is<Possible>(answer) || failure.route.position !== answer.route.position) return false;
    const route = facts.routes.at(failure.route);
    const to = route.to;
    const reason = route.reason;
    return route.first === null && is<Raising>(reason) && is<CallerError>(to)
        && reason.error.position === 3 && to.error.position === 3;
}
