import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { ByFlag, Either, type Release, type ReleaseStep } from "@core/bodies/release";
import type { Slot } from "@core/storage/slot";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import type { Releases } from "@program/targets/releases";
import { runtimeTakefrom } from "../../runtime/catalog.js";
import { TruthLiteral } from "../../tree/literal.js";
import { Assign, If, type Statement } from "../../tree/statement.js";
import { runtimeCall } from "../adapters/apply.js";
import { endKnown } from "../types/environment.js";
import { ending, Endings } from "./ending.js";
import { type ExpressionId, method0 } from "../frame/expression.js";
import type { Flags } from "./flags.js";
import type { Frame } from "../frame/frame.js";
import { followed, movedOut } from "../slots/moved.js";
import { placeSpot } from "../values/place.js";
import type { Source } from "../frame/source.js";

// The lists of a body and its flags.
export class Lists {
    readonly releases: borrow<Releases, releases>;
    readonly flags: borrow<Flags, flags>;

    constructor(releases: Releases, flags: Flags) {
        this.releases = releases;
        this.flags = flags;
    }
}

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

function release(frame: mut<Frame>, source: Source, plan: Lists, id: Id<ReleaseStep>, step: Release): Statement {
    const value = owner(frame, source, step);
    const loop = frame.loop;
    const known = frame.link.layout.releasing.throws(step.type) ? source.code.end(step.place) : null;
    const call = known === null ? ending(frame.link, step.type, value, loop) : endKnown(frame.link, known, value, loop);
    const condition = step.when;
    if (!is<ByFlag>(condition)) return call;
    let body = new IdList<Statement>();
    const flag = plan.flags.value(condition.flag);
    // The flag can be read again after a release on the exit of an inner scope.
    if (plan.flags.readAgain(id)) {
        const no = frame.link.tree.expressions.add(new TruthLiteral(false));
        body.append(frame.link.tree.addStatement(new Assign(flag, no)));
    }
    body.append(frame.link.tree.addStatement(call));
    const block = frame.link.tree.block(body);
    return new If(flag, block, null);
}

function append(frame: mut<Frame>, source: Source, plan: Lists, chain: mut<Endings>, list: uint32): void {
    for (let at = list; at !== 0; at = plan.releases.rest(at)) {
        const id = plan.releases.first(at);
        const step = source.code.facts.releases.at(id);
        const throws = plan.releases.fails(id);
        if (!is<Either>(step)) {
            const row = release(frame, source, plan, id, step);
            chain.add(frame.link, row, throws);
            continue;
        }
        const first = releaseList(frame, source, plan, plan.releases.of(step.first));
        const second = releaseList(frame, source, plan, plan.releases.of(step.second));
        const firstRun = first.finish(frame.link);
        const secondRun = second.finish(frame.link);
        const yes = frame.link.tree.block(firstRun);
        const no = frame.link.tree.block(secondRun);
        const flag = plan.flags.value(step.flag);
        chain.add(frame.link, new If(flag, yes, second.count() === 0 ? null : no), throws);
    }
}

// The statements of one list.
export function releaseList(frame: mut<Frame>, source: Source, plan: Lists, list: uint32): Endings {
    let chain = new Endings();
    append(frame, source, plan, chain, list);
    return move(chain);
}

// The lists of several scopes, the inner one first.
export function releaseLists(frame: mut<Frame>, source: Source, plan: Lists, lists: Uint32Vector, mark: Statement | null): Endings {
    let chain = new Endings();
    if (mark !== null) chain.add(frame.link, mark, false);
    for (let position: uint32 = 0; position < lists.count(); position += 1) append(frame, source, plan, chain, lists.at(position));
    return move(chain);
}
