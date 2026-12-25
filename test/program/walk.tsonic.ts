import { Id } from "../../src/base/identity/id.js";
import { IdList } from "../../src/base/identity/list.js";
import { Block } from "../../src/core/storage/block.js";
import { Builder } from "../../src/core/bodies/builder.js";
import { BreakExit, ContinueExit, Leave, Loop, ReturnExit } from "../../src/core/operations/control.js";
import { Edge, wayCompleted, wayLeft, wayReleased } from "../../src/core/bodies/edge.js";
import { LoopMark } from "../../src/core/storage/marks.js";
import { OperationRow } from "../../src/core/operations/operation.js";
import { Origin, roleWritten } from "../../src/core/storage/origin.js";
import { Release, ReleaseList, ScopeExit, always } from "../../src/core/bodies/release.js";
import type { Place } from "../../src/core/storage/place.js";
import { SlotName } from "../../src/core/storage/slot.js";
import { Facts, Verified } from "../../src/core/bodies/verified.js";
import { after, afterLoop, afterRelease, control, Cursor, enterBody, enterStep, exitOf, last, loopBody,
    loopStep, propagate } from "../../src/core/bodies/walk.js";
import { is, move } from "../../src/platform/core.js";
import type { Node } from "../../src/syntax/nodes/node.js";
import { ownedPassing, type TypeRow } from "../../src/types/rows/type-rows.js";

export function phases(): boolean {
    const empty = new Block(0, 0);
    const mark = new Id<LoopMark>(0);
    const outer = new Id<LoopMark>(1);
    const loop = new Loop(mark, empty, empty);
    return afterLoop(loop, loopBody, null).same(enterStep)
        && afterLoop(loop, loopStep, null).same(enterBody)
        && afterLoop(loop, loopBody, new ContinueExit(mark)).same(enterStep)
        && afterLoop(loop, loopBody, new BreakExit(mark)).same(after)
        && afterLoop(loop, loopBody, new BreakExit(outer)).same(propagate)
        && afterLoop(loop, loopStep, new ContinueExit(outer)).same(propagate)
        && afterLoop(loop, loopBody, new ReturnExit(null)).same(propagate);
}

export function order(): boolean {
    let builder = new Builder();
    const type = new Id<TypeRow>(0);
    const origin = new Origin(new Id<Node>(0), roleWritten);
    const input = builder.input(type, ownedPassing, new SlotName("x", origin));
    const place = builder.place(input);
    let inside = new IdList<OperationRow>();
    const mark = builder.loop();
    const jump = builder.append(inside, origin, new Leave(new BreakExit(mark)));
    const child = builder.rows.block(inside);
    let outside = new IdList<OperationRow>();
    const empty = builder.rows.block(outside);
    const loop = builder.append(outside, origin, new Loop(mark, child, empty));
    const done = builder.append(outside, origin, new Leave(new ReturnExit(null)));
    const block = builder.rows.block(outside);
    const body = move(builder).finish(block, null);
    const cursor = new Cursor(body.root, 0);
    const first = cursor.current(body);
    const second = cursor.next().current(body);
    const nested = last(body, child);
    const end = last(body, block);
    return first !== null && first.same(loop) && second !== null && second.same(done)
        && cursor.next().next().current(body) === null && last(body, empty) === null
        && nested !== null && nested.same(jump) && end !== null && end.same(done)
        && is<Loop>(control(body.rows.operations.at(first).operation))
        && is<Leave>(control(body.rows.operations.at(second).operation))
        && body.rows.places.at(place).type.same(type) && body.rows.pool.at(body.inputs, 0).same(input);
}

export function releases(): boolean {
    let builder = new Builder();
    const scope = builder.root;
    let operations = new IdList<OperationRow>();
    const origin = new Origin(new Id<Node>(0), roleWritten);
    const operation = builder.append(operations, origin, new Leave(new ReturnExit(null)));
    const block = builder.rows.block(operations);
    const body = move(builder).finish(block, null);
    const exact = new Edge(operation, wayLeft);
    const missing = new Edge(operation, wayCompleted);
    const fallback = new Edge(operation, wayReleased);
    let facts = new Facts();
    let exits = new IdList<ScopeExit>();
    const step = facts.releases.add(new Release(new Id<Place>(0), new Id<TypeRow>(0), always, true));
    const list = facts.lists.add(new ReleaseList(step, null));
    const first = facts.exits.add(new ScopeExit(scope, fallback, list));
    const second = facts.exits.add(new ScopeExit(scope, exact, null));
    exits.append(first);
    exits.append(second);
    const rows = facts.pool.run(exits);
    facts.scopes.append(rows);
    const verified = new Verified(move(body), move(facts));
    const original = afterRelease(verified, scope, exact);
    const replaced = afterRelease(verified, scope, missing);
    return original !== null && original.releases === null && replaced !== null && replaced.releases !== null
        && exitOf(verified, scope, missing) === null;
}
