import { Edge, wayLeft } from "../../../src/core/bodies/edge.js";
import { Id } from "../../../src/base/identity/id.js";
import type { InstanceKey } from "../../../src/core/storage/key.js";
import { PairIndex } from "../../../src/base/identity/pair-index.js";
import {
    type Action,
    Always,
    type Flag,
    Install,
    Lose,
    RunEnd,
    Select,
    type Frame,
    FailedEnd,
    Finalizer,
    Handler,
    Closer,
    Possible,
    ResumeWaiting,
    type Start,
} from "../../../src/core/bodies/release.js";
import type { Slot } from "../../../src/core/storage/slot.js";
import type { Verified } from "../../../src/core/bodies/verified.js";
import { ClosingBody, Raising, Returning, Value } from "../../../src/core/bodies/ways.js";
import { type borrow, is, type uint32 } from "../../../src/platform/core.js";
import type { Program } from "../../../src/program/rows/program.js";

// The source programs have just one kind of fallible owned value in
// the caller. A possible failure must have its own FailedEnd start.
export function closeEffects(program: Program): string {
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    let releases: uint32 = 0;
    for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
        const at = new Id<Action>(i);
        const action = code.action(at);
        if (!is<RunEnd>(action.work)) {
            continue;
        }
        releases += 1;
        const failure = action.failure;
        if (!is<Possible>(failure)) {
            continue;
        }
        for (let j: uint32 = 0; j < code.startCount(); j += 1) {
            const id = new Id<Start>(j);
            const site = code.start(id).site;
            if (!is<FailedEnd>(site) || !site.action.same(at)) {
                continue;
            }
            const answer = code.answer(id);
            if (is<Possible>(answer) && answer.route.same(failure.route)) {
                return "fails";
            }
        }
        return "missing failure start";
    }
    return releases === 0 ? "no end" : "quiet";
}

// Only the explicit throws in cleanup count here. Closing the awaited
// task has its own possible failure, even when a local catch handles ours.
export function cleanupThrows(program: Program): string {
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    let handlers: uint32 = 0;
    let escapes: uint32 = 0;
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const id = new Id<Start>(i);
        const start = code.start(id);
        const site = start.site;
        const closing = start.closing;
        if (closing === null || !is<Edge>(site) || !site.way.same(wayLeft)) {
            continue;
        }
        const answer = code.answer(id);
        if (!is<Possible>(answer)) {
            return "missing route";
        }
        const route = code.route(answer.route);
        const reason = route.reason;
        const active = code.arrival(answer.route).closing;
        if (is<Handler>(route.to) && is<Raising>(reason) && active !== null && active.same(closing)) {
            handlers += 1;
        } else if (is<Closer>(route.to) && is<ClosingBody>(reason) && reason.error !== null && active === null) {
            escapes += 1;
        } else {
            return "lost close";
        }
    }
    if (handlers !== 1 || escapes > 1) {
        return "unexpected throw count";
    }
    return escapes === 0 ? "caught" : "rethrown";
}

export function uniqueEnds(program: Program): boolean {
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    let ends = new PairIndex();
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const start = new Id<Start>(i);
        const rows = code.exits(start);
        for (let j: uint32 = 0; j < rows.count; j += 1) {
            const span = code.exit(code.at(rows, j));
            let at = span.first;
            while (at !== null && (span.after === null || !span.after.same(at))) {
                const action = code.action(at);
                at = action.then;
                const work = action.work;
                if (!is<RunEnd>(work)) {
                    continue;
                }
                const release = code.release(work.step);
                if (!is<Always>(release.when)) {
                    continue;
                }
                if (ends.insert(i, release.place.position, 0) !== null) {
                    return false;
                }
            }
        }
    }
    return ends.count() !== 0;
}

// At the same await two callers have different pending transfers. The
// operation has both roots in its may set. Each frame must have just its own.
export function exactWaits(program: Program): boolean {
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    let error = false;
    let value = false;
    if (code.frameRowCount() !== 2) {
        return false;
    }
    for (let i: uint32 = 0; i < 2; i += 1) {
        const frame = code.frameRow(new Id<Frame>(i));
        const wait = frame.waiting;
        if (wait === null || code.live(frame.point).count !== 2 || frame.live.count !== 1) {
            return false;
        }
        const root = code.body.place(code.livePlace(code.at(frame.live, 0)).place).root;
        if (!is<Id<Slot>>(root)) {
            return false;
        }
        const reason = code.waiting(wait).reason;
        if (is<Raising>(reason)) {
            error = root.same(reason.error);
        }
        if (is<Returning>(reason) && is<Value>(reason.result)) {
            value = root.same(reason.result.slot);
        }
    }
    return error && value;
}

export function rootLoss(program: Program): boolean {
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    let found = false;
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const start = new Id<Start>(i);
        if (!is<FailedEnd>(code.start(start).site)) {
            continue;
        }
        const rows = code.exits(start);
        let crossed = false;
        for (let j: uint32 = 0; j < rows.count; j += 1) {
            const span = code.exit(code.at(rows, j));
            if (span.scope.position !== 0) {
                continue;
            }
            if (crossed) {
                return false;
            }
            crossed = true;
            if (span.first === null || span.after !== null) {
                continue;
            }
            const work = code.action(span.first).work;
            if (is<Lose>(work)) {
                found = true;
            }
            if (is<Select>(work) && work.yes !== null && is<Lose>(code.action(work.yes).work)) {
                found = true;
            }
        }
    }
    return found;
}

export function receiverEnd(program: Program): boolean {
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        const instance = program.instance(new Id<InstanceKey>(i));
        const receiver = instance.form.receiver;
        if (receiver === null) {
            continue;
        }
        const code: borrow<Verified> = instance.code;
        for (let j: uint32 = 0; j < code.actionCount(); j += 1) {
            const end = code.action(new Id<Action>(j));
            const failure = end.failure;
            if (!is<RunEnd>(end.work) || !is<Possible>(failure)) {
                continue;
            }
            const first = code.route(failure.route).first;
            if (first === null) {
                return false;
            }
            const action = code.action(first);
            const work = action.work;
            if (!is<RunEnd>(work) || action.then !== null) {
                return false;
            }
            const place = code.body.place(code.release(work.step).place);
            const root = place.root;
            return is<Id<Slot>>(root) && root.same(receiver) && place.steps.count === 0;
        }
    }
    return false;
}

export function closesOutstanding(program: Program): boolean {
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    if (code.frameRowCount() !== 1) {
        return false;
    }
    const frame = code.frameRow(new Id<Frame>(0));
    const outstanding = frame.outstanding;
    if (frame.live.count !== 0 || outstanding === null) {
        return false;
    }
    const close = code.answer(frame.close);
    if (!is<Possible>(close)) {
        return false;
    }
    const first = code.route(close.route).first;
    if (first === null) {
        return false;
    }
    const action = code.action(first);
    const work = action.work;
    if (!is<RunEnd>(work) || action.then !== null) {
        return false;
    }
    const release = code.release(work.step);
    const place = code.body.place(release.place);
    const root = place.root;
    return !release.plain && is<Id<Slot>>(root) && root.same(outstanding) && place.steps.count === 0;
}

// A failure inside cleanup first enters the local finalizer. The
// saved route either enters a local catch or escapes to the closer.
export function nestedFailure(program: Program, expected: uint32): string {
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const start = new Id<Start>(i);
        const closing = code.start(start).closing;
        const answer = code.answer(start);
        if (closing === null || !is<Possible>(answer)) {
            continue;
        }
        const route = code.route(answer.route);
        const to = route.to;
        if (!is<Finalizer>(to) || !is<Raising>(route.reason)) {
            continue;
        }
        const pending = code.waiting(to.waiting);
        if (!is<Raising>(pending.reason) || pending.closing === null || !closing.same(pending.closing)) {
            return "lost pending";
        }
        let resume = pending.resume;
        let depth: uint32 = 1;
        while (depth < expected) {
            const next = code.route(resume).to;
            if (!is<Finalizer>(next)) {
                return "lost finalizer";
            }
            const again = code.waiting(next.waiting);
            const active = code.arrival(resume).closing;
            if (
                !is<Raising>(code.route(resume).reason) ||
                !is<Raising>(again.reason) ||
                active === null ||
                !active.same(closing) ||
                again.closing === null ||
                !again.closing.same(closing)
            ) {
                return "lost nested error";
            }
            resume = again.resume;
            depth += 1;
        }
        const saved = code.route(resume);
        const restored = code.arrival(resume).closing;
        if (is<Handler>(saved.to) && is<Raising>(saved.reason) && restored !== null && restored.same(closing)) {
            return "handler";
        }
        const why = saved.reason;
        if (is<Closer>(saved.to) && is<ClosingBody>(why) && why.error !== null && restored === null) {
            return "closer";
        }
    }
    return "missing";
}

// A throw from the inner finalizer displaces a return. The outer
// finalizer then resumes the throw, including the fallible iterator end.
export function resumedFailure(program: Program): boolean {
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const answer = code.answer(new Id<Start>(i));
        if (!is<Possible>(answer)) {
            continue;
        }
        const to = code.route(answer.route).to;
        if (!is<ResumeWaiting>(to)) {
            continue;
        }
        const pending = code.waiting(to.waiting);
        if (!is<Raising>(pending.reason)) {
            continue;
        }
        const restored = code.arrival(answer.route);
        if (restored.waiting !== null || restored.closing !== null) {
            return false;
        }
        const end = code.route(pending.resume).first;
        if (end === null || !is<Possible>(code.action(end).failure)) {
            continue;
        }
        for (let j: uint32 = 0; j < code.startCount(); j += 1) {
            const start = code.start(new Id<Start>(j));
            const site = start.site;
            if (is<FailedEnd>(site) && site.action.same(end)) {
                return start.waiting === null && start.closing === null;
            }
        }
    }
    return false;
}

// The iterator fails before the root is crossed. The earlier local has
// one ordinary end there, followed by loss of the undelivered result.
export function orderedLoss(program: Program): boolean {
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const start = new Id<Start>(i);
        if (!is<FailedEnd>(code.start(start).site)) {
            continue;
        }
        const answer = code.answer(start);
        if (!is<Possible>(answer)) {
            continue;
        }
        const first = code.route(answer.route).first;
        if (first === null) {
            continue;
        }
        const end = code.action(first);
        if (end.scope.position !== 0 || !is<RunEnd>(end.work) || end.then === null) {
            continue;
        }
        const last = code.action(end.then);
        if (last.scope.position !== 0 || last.then !== null) {
            continue;
        }
        const work = last.work;
        if (is<Lose>(work)) {
            return true;
        }
        if (is<Select>(work) && work.yes !== null && is<Lose>(code.action(work.yes).work)) {
            return true;
        }
    }
    return false;
}

// One presence bit, set both when the aggregate arrives and when its
// innermost field is replaced. The intervening conditional move clears it.
export function nestedInstall(program: Program): boolean {
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    if (code.flagCount() !== 1) {
        return false;
    }
    const flag = code.flag(new Id<Flag>(0));
    if (flag.start) {
        return false;
    }
    let installs: uint32 = 0;
    let moves: uint32 = 0;
    for (let i: uint32 = 0; i < flag.changes.count; i += 1) {
        const change = code.change(code.at(flag.changes, i));
        const at = change.at;
        if (is<Id<Start>>(at)) {
            if (!change.value) {
                moves += 1;
            }
        } else if (is<Install>(code.action(at).work) && change.value) {
            installs += 1;
        }
    }
    return installs === 2 && moves === 1;
}
