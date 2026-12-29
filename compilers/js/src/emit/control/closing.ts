import { asyncSequenceForm } from "@core/bodies/function";
import { Possible, type StartId, Suspend } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import { Start } from "@core/operations/control";
import type { OperationId } from "@core/operations/operation";
import { rootScope } from "@core/storage/marks";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import type { Block } from "../../tree/block.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Routes } from "../releases/routes.js";
import { actions } from "../releases/tails.js";

// The close of Start is the only way out before the first request.
export function initialClose(code: Verified, id: OperationId): StartId | null {
    const starts = code.starts(id);
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const start = code.at(starts, i);
        if (is<Suspend>(code.start(start).site) && is<Possible>(code.answer(start))) {
            return code.frame(start).close;
        }
    }
    return null;
}

export function unopened(frame: mut<Frame>, routes: Routes): Block | null {
    const source: borrow<Source> = routes.flags.source;
    if (!source.form.same(asyncSequenceForm)) {
        return null;
    }
    const code: borrow<Verified> = source.code;
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        if (!is<Start>(code.body.row(id).operation)) {
            continue;
        }
        const start = initialClose(code, id);
        if (start === null || !routes.flags.projection.matters(start)) {
            return null;
        }
        const answer = code.answer(start);
        if (!is<Possible>(answer)) {
            return null;
        }
        const route = code.route(answer.route);
        frame.enter();
        routes.flags.declare(frame, rootScope());
        routes.flags.apply(frame, start);
        const work = actions(frame, routes, route.first, null, route.reason);
        for (let i: uint32 = 0; i < work.count(); i += 1) {
            frame.include(work.at(i));
        }
        const end = frame.leave();
        if (work.count() === 0) {
            return null;
        }
        return frame.link.tree.block(end);
    }
    return null;
}
