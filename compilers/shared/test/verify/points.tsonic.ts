import { Id } from "../../src/base/identity/id.js";
import { IdList } from "../../src/base/identity/list.js";
import { Builder } from "../../src/core/bodies/builder.js";
import { Call as CallExpression, Literal } from "../../src/core/bodies/expressions.js";
import { Child } from "../../src/core/bodies/links.js";
import type { LivePlace, Start, Support, Waiting } from "../../src/core/bodies/release.js";
import { Evaluate, Sequence } from "../../src/core/bodies/statements.js";
import {
    BodyStamps,
    Complete,
    Enter,
    ExpressionRef,
    Handoff,
    Invoke,
    Observe,
    ProofOnly,
    StatementRef,
} from "../../src/core/bodies/structure.js";
import { PointUses } from "../../src/core/bodies/uses.js";
import {
    Callee,
    Facts,
    neverFails,
    OperationFacts,
    Outcome,
    Use,
    UseDetails,
    useTake,
    Verified,
} from "../../src/core/bodies/verified.js";
import { Call, type Target } from "../../src/core/operations/call.js";
import type { OperationId, OperationRow } from "../../src/core/operations/operation.js";
import type { Constant } from "../../src/core/storage/constant.js";
import type { InstanceKey } from "../../src/core/storage/key.js";
import { Origin, roleWritten } from "../../src/core/storage/origin.js";
import type { Taken } from "../../src/core/storage/place.js";
import { Run, type VerifiedPool } from "../../src/core/storage/run.js";
import { move, type uint32 } from "../../src/platform/core.js";
import { appendRow, createList } from "../../src/platform/list.js";
import type { Node } from "../../src/syntax/nodes/node.js";
import { ownedPassing, type TypeRow } from "../../src/types/rows/type-rows.js";
import { validPoints } from "../../src/verify/checks/points.js";

function callFacts(id: OperationId, second: Id<Constant>): Facts {
    let facts = new Facts(neverFails);
    let inputs = new IdList<Use>();
    const details = new UseDetails(
        new Callee(),
        ownedPassing,
        new Run<Support, VerifiedPool>(0, 0),
        new Run<Start, VerifiedPool>(0, 0),
    );
    inputs.append(facts.uses.add(new Use(id, 0, useTake, new Id<Constant>(0), details)));
    inputs.append(facts.uses.add(new Use(id, 1, useTake, second, details)));
    const uses = facts.pool.run(inputs);
    facts.operations.append(
        new OperationFacts(
            new Outcome(true, false, true),
            new Run<Start, VerifiedPool>(0, 0),
            new Run<LivePlace, VerifiedPool>(0, 0),
            new Run<Waiting, VerifiedPool>(0, 0),
            uses,
        ),
    );
    return move(facts);
}

export function checked(fault: uint32): boolean {
    let stamps = new BodyStamps();
    const other = stamps.next();
    let builder = new Builder(stamps.next());
    const site = new Origin(new Id<Node>(1), roleWritten);
    const type = new Id<TypeRow>(0);
    const root = builder.statement(site);
    const enter = builder.point(new Enter());
    const statement = builder.statement(site);
    const call = builder.expression(site, type);
    const first = new Id<Constant>(0);
    const second = fault === 3 ? new Id<Constant>(1) : first;
    const a = builder.expression(site, type);
    builder.point(new Observe());
    builder.endExpression(a, new Literal(first));
    const b = builder.expression(site, type);
    builder.point(new Observe());
    builder.endExpression(b, new Literal(first));
    const handoff = builder.point(new Handoff());
    const invoke = builder.point(new Invoke());
    let inputs = createList<Child>();
    appendRow(inputs, new Child(a, ownedPassing, handoff, null));
    const ref = fault === 1 ? a : fault === 2 ? new ExpressionRef(other, b.position) : b;
    appendRow(inputs, new Child(ref, ownedPassing, handoff, null));
    const target = new Id<InstanceKey>(0);
    let argumentsList = new IdList<Taken>();
    argumentsList.append(builder.rows.taken.add(first));
    argumentsList.append(builder.rows.taken.add(second));
    const given = builder.rows.pool.run(argumentsList);
    const point = fault === 4 ? builder.point(new ProofOnly()) : invoke;
    let ops = new IdList<OperationRow>();
    const id = builder.append(ops, site, new Call(null, target, given), point);
    builder.endExpression(call, new CallExpression<Child, Target>(target, null, null, move(inputs), handoff, invoke));
    const taken = builder.point(new Complete());
    builder.endStatement(statement, new Evaluate<Child>(new Child(call, ownedPassing, taken, null)));
    let children = createList<StatementRef>();
    if (fault !== 5) {
        appendRow(children, statement);
    }
    const end = builder.point(new Complete());
    const scope = builder.scopeRef(builder.root);
    builder.endStatement(root, new Sequence(scope, move(children), enter, end));
    const block = builder.rows.block(ops);
    const verified = new Verified(move(builder).finish(block, null), callFacts(id, second));
    if (!validPoints(verified)) {
        return false;
    }
    const points = new PointUses(verified);
    return (
        points.count(handoff) === 0 &&
        points.count(invoke) === 1 &&
        points.operation(invoke, 0).same(id) &&
        points.takes(a).count() === 1 &&
        points.takes(a).at(0).position === 0 &&
        points.takes(b).count() === 1 &&
        points.takes(b).at(0).position === 1
    );
}

export function empty(repeated: boolean): boolean {
    let stamps = new BodyStamps();
    let builder = new Builder(stamps.next());
    const site = new Origin(new Id<Node>(1), roleWritten);
    const root = builder.statement(site);
    const enter = builder.point(new Enter());
    const end = builder.point(new Complete());
    const scope = builder.scopeRef(builder.root);
    builder.endStatement(root, new Sequence(scope, createList<StatementRef>(), enter, repeated ? enter : end));
    const block = builder.rows.block(new IdList<OperationRow>());
    const code = new Verified(move(builder).finish(block, null), new Facts(neverFails));
    return validPoints(code);
}
