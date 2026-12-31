import { BodyStamps } from "../../src/core/bodies/structure.js";
import { ProofScope } from "../lowering/proof.tsonic.js";
import { Id } from "../../src/base/identity/id.js";
import { IdList } from "../../src/base/identity/list.js";
import { Block } from "../../src/core/storage/block.js";
import { Builder } from "../../src/core/bodies/builder.js";
import { BreakExit, ContinueExit, Leave, Loop, ReturnExit } from "../../src/core/operations/control.js";
import { Edge, wayLeft } from "../../src/core/bodies/edge.js";
import { LoopMark } from "../../src/core/storage/marks.js";
import { OperationRow } from "../../src/core/operations/operation.js";
import { Origin, roleWritten } from "../../src/core/storage/origin.js";
import {
    Action,
    always,
    Caller,
    CallerError,
    FailedEnd,
    type FlagChange,
    Possible,
    Release,
    Route,
    RunEnd,
    ScopeExit,
    Start,
} from "../../src/core/bodies/release.js";
import { Raising, Returning, Void } from "../../src/core/bodies/ways.js";
import { Run, type VerifiedPool } from "../../src/core/storage/run.js";
import { SlotName } from "../../src/core/storage/slot.js";
import { Facts, releaseFailureOnly, Verified } from "../../src/core/bodies/verified.js";
import {
    after,
    afterLoop,
    control,
    Cursor,
    enterBody,
    enterStep,
    last,
    loopBody,
    loopStep,
    propagate,
} from "../../src/core/bodies/walk.js";
import { is, move } from "../../src/platform/core.js";
import type { Node } from "../../src/syntax/nodes/node.js";
import { ownedPassing, type TypeRow } from "../../src/types/rows/type-rows.js";

export function phases(): boolean {
    const empty = new Block(0, 0);
    const mark = new Id<LoopMark>(0);
    const outer = new Id<LoopMark>(1);
    const loop = new Loop(mark, empty, empty);
    return (
        afterLoop(loop, loopBody, null).same(enterStep) &&
        afterLoop(loop, loopStep, null).same(enterBody) &&
        afterLoop(loop, loopBody, new ContinueExit(mark)).same(enterStep) &&
        afterLoop(loop, loopBody, new BreakExit(mark)).same(after) &&
        afterLoop(loop, loopBody, new BreakExit(outer)).same(propagate) &&
        afterLoop(loop, loopStep, new ContinueExit(outer)).same(propagate) &&
        afterLoop(loop, loopBody, new ReturnExit(null)).same(propagate)
    );
}

export function order(): boolean {
    let stamps = new BodyStamps();
    let builder = new Builder(stamps.next());
    const type = new Id<TypeRow>(0);
    const origin = new Origin(new Id<Node>(0), roleWritten);
    const proof = new ProofScope(builder, origin);
    const input = builder.input(type, ownedPassing, new SlotName("x", origin));
    const place = builder.place(input);
    let inside = new IdList<OperationRow>();
    const mark = builder.loop();
    const jump = builder.append(inside, origin, new Leave(new BreakExit(mark)), proof.point);
    const child = builder.rows.block(inside);
    let outside = new IdList<OperationRow>();
    const empty = builder.rows.block(outside);
    const loop = builder.append(outside, origin, new Loop(mark, child, empty), proof.point);
    const done = builder.append(outside, origin, new Leave(new ReturnExit(null)), proof.point);
    const block = builder.rows.block(outside);
    proof.close(builder);
    const body = move(builder).finish(block, null);
    const cursor = new Cursor(body.root, 0);
    const first = cursor.current(body);
    const second = cursor.next().current(body);
    const nested = last(body, child);
    const end = last(body, block);
    return (
        first !== null &&
        first.same(loop) &&
        second !== null &&
        second.same(done) &&
        cursor.next().next().current(body) === null &&
        last(body, empty) === null &&
        nested !== null &&
        nested.same(jump) &&
        end !== null &&
        end.same(done) &&
        is<Loop>(control(body.rows.operations.at(first).operation)) &&
        is<Leave>(control(body.rows.operations.at(second).operation)) &&
        body.rows.places.at(place).type.same(type) &&
        body.rows.pool.at(body.inputs, 0).same(input)
    );
}

// The original return has one end. Its failure has already consumed that
// owner, so even in the same scope the remaining interval is empty.
export function releases(): boolean {
    let stamps = new BodyStamps();
    let builder = new Builder(stamps.next());
    const scope = builder.root;
    const origin = new Origin(new Id<Node>(0), roleWritten);
    const proof = new ProofScope(builder, origin);
    const type = new Id<TypeRow>(0);
    const input = builder.input(type, ownedPassing, new SlotName("x", origin));
    const place = builder.place(input);
    const error = builder.result(type, ownedPassing);
    let operations = new IdList<OperationRow>();
    const operation = builder.append(operations, origin, new Leave(new ReturnExit(null)), proof.point);
    const block = builder.rows.block(operations);
    proof.close(builder);
    const body = move(builder).finish(block, null);
    let facts = new Facts(releaseFailureOnly);
    const failure = facts.routes.add(new Route(new Raising(error), null, new CallerError(error)));
    const step = facts.releases.add(new Release(place, type, always, false, false));
    const action = facts.actions.add(
        new Action(scope, new RunEnd(step), null, new Possible(failure), new Run<FlagChange, VerifiedPool>(0, 0)),
    );
    const result = new Void();
    const normal = facts.routes.add(new Route(new Returning(result), action, new Caller(result)));
    const leave = facts.starts.add(new Start(new Edge(operation, wayLeft), null, null));
    const failed = facts.starts.add(new Start(new FailedEnd(action), null, null));
    facts.answers.append(new Possible(normal));
    facts.answers.append(new Possible(failure));
    let leaving = new IdList<ScopeExit>();
    leaving.append(facts.exits.add(new ScopeExit(scope, leave, action, null)));
    facts.spans.append(facts.pool.run(leaving));
    let empty = new IdList<ScopeExit>();
    empty.append(facts.exits.add(new ScopeExit(scope, failed, null, null)));
    facts.spans.append(facts.pool.run(empty));
    const verified = new Verified(move(body), move(facts));
    const first = verified.exit(verified.at(verified.exits(leave), 0)).first;
    const lastExit = verified.exit(verified.at(verified.exits(failed), 0));
    const answer = verified.answer(failed);
    const onError = verified.action(action).failure;
    return (
        first !== null &&
        first.same(action) &&
        lastExit.start.same(failed) &&
        lastExit.first === null &&
        lastExit.after === null &&
        is<Possible>(answer) &&
        is<Possible>(onError) &&
        onError.route.same(answer.route) &&
        is<CallerError>(verified.route(answer.route).to)
    );
}
