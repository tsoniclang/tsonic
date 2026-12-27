import { Id } from "../../../src/base/identity/id.js";
import { type Action, RunEnd } from "../../../src/core/bodies/release.js";
import type { Verified } from "../../../src/core/bodies/verified.js";
import { FailedEnd, Possible, type Start } from "../../../src/core/bodies/ways.js";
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
        if (!is<RunEnd>(action.work)) continue;
        releases += 1;
        const failure = action.failure;
        if (!is<Possible>(failure)) continue;
        for (let j: uint32 = 0; j < code.startCount(); j += 1) {
            const id = new Id<Start>(j);
            const site = code.start(id).site;
            if (!is<FailedEnd>(site) || !site.action.same(at)) continue;
            const answer = code.answer(id);
            if (is<Possible>(answer) && answer.route.same(failure.route)) return "fails";
        }
        return "missing failure start";
    }
    return releases === 0 ? "no end" : "quiet";
}
