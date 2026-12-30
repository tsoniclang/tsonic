import { Fillers } from "../../src/core/bodies/fillers.js";
import { Id } from "../../src/base/identity/id.js";
import { IdList } from "../../src/base/identity/list.js";
import { Builder } from "../../src/core/bodies/builder.js";
import {
    CallPoints,
    Construct,
    type ConstructionPart,
    Initializer,
    Interpolate,
    Call as CallExpression,
    ArmInstalls,
    Coalesce,
    Element,
    Literal,
    Projection,
    Read,
    Scalar,
    ShortCircuit,
} from "../../src/core/bodies/expressions.js";
import { Child } from "../../src/core/bodies/links.js";
import type { LivePlace, Start, Support, Waiting } from "../../src/core/bodies/release.js";
import {
    Branch,
    Evaluate,
    Sequence,
    Store,
    StorePoints,
    StoreCondition,
    PatternCheck,
} from "../../src/core/bodies/statements.js";
import {
    Acquire,
    Activate,
    Check,
    Install,
    SelectPlace,
    Test,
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
    useRead,
    None,
    Verified,
} from "../../src/core/bodies/verified.js";
import { ArrayBuild, Join } from "../../src/core/operations/build.js";
import { Call, type Target } from "../../src/core/operations/call.js";
import { Arithmetic, Bound, Test as Presence, below, through } from "../../src/core/operations/compute.js";
import { ListAction, listInsert, listLen, listPop, MachineTarget } from "../../src/core/operations/machine.js";
import { Choose } from "../../src/core/operations/control.js";
import type { OperationId, OperationRow } from "../../src/core/operations/operation.js";
import type { Constant } from "../../src/core/storage/constant.js";
import type { InstanceKey } from "../../src/core/storage/key.js";
import { Origin, roleWritten } from "../../src/core/storage/origin.js";
import { domainInt32 } from "../../src/names/declarations/standard.js";
import { opAdd } from "../../src/syntax/tokens/operators.js";
import { modeWrapping, NumericOperation } from "../../src/types/domains/operators.js";
import { type Operand, Place, type PlaceId, type Taken, TargetStep } from "../../src/core/storage/place.js";
import { SlotName, type SlotId } from "../../src/core/storage/slot.js";
import { Copy, Borrow, Move, Write } from "../../src/core/operations/transfer.js";
import { Run, type VerifiedPool } from "../../src/core/storage/run.js";
import { move, type uint32, type mut } from "../../src/platform/core.js";
import { appendRow, createList } from "../../src/platform/list.js";
import type { Node } from "../../src/syntax/nodes/node.js";
import { mutablePassing, ownedPassing, readPassing, type TypeRow } from "../../src/types/rows/type-rows.js";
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
    builder.endExpression(a, new Literal(first, null));
    const b = builder.expression(site, type);
    builder.point(new Observe());
    builder.endExpression(b, new Literal(first, null));
    const handoff = builder.point(new Handoff());
    const invoke = builder.point(new Invoke());
    let inputs = createList<Child>();
    appendRow(inputs, new Child(a, ownedPassing, handoff, null, null));
    const ref = fault === 1 ? a : fault === 2 ? new ExpressionRef(other, b.position) : b;
    appendRow(inputs, new Child(ref, ownedPassing, handoff, null, null));
    const target = new Id<InstanceKey>(0);
    let argumentsList = new IdList<Taken>();
    argumentsList.append(builder.rows.taken.add(first));
    argumentsList.append(builder.rows.taken.add(second));
    const given = builder.rows.pool.run(argumentsList);
    const point = fault === 4 ? builder.point(new ProofOnly()) : invoke;
    let ops = new IdList<OperationRow>();
    const id = builder.append(ops, site, new Call(null, target, given), point);
    builder.endExpression(
        call,
        new CallExpression<Child, Target>(target, null, null, move(inputs), new CallPoints(handoff, invoke, null)),
    );
    const taken = builder.point(new Complete());
    builder.endStatement(statement, new Evaluate<Child>(new Child(call, ownedPassing, taken, null, null)));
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
    const points = new PointUses(verified, new Fillers(verified.body));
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

function reached(facts: mut<Facts>, ids: IdList<Use>): void {
    const uses = facts.pool.run(ids);
    facts.operations.append(
        new OperationFacts(
            new Outcome(true, false, true),
            new Run<Start, VerifiedPool>(0, 0),
            new Run<LivePlace, VerifiedPool>(0, 0),
            new Run<Waiting, VerifiedPool>(0, 0),
            uses,
        ),
    );
}

function copiedFacts(call: OperationId, a: SlotId, b: SlotId): Facts {
    let facts = new Facts(neverFails);
    for (let i: uint32 = 0; i < call.position; i += 1) {
        reached(facts, new IdList<Use>());
    }
    const details = new UseDetails(
        new Callee(),
        readPassing,
        new Run<Support, VerifiedPool>(0, 0),
        new Run<Start, VerifiedPool>(0, 0),
    );
    let inputs = new IdList<Use>();
    inputs.append(facts.uses.add(new Use(call, 0, useTake, a, details)));
    inputs.append(facts.uses.add(new Use(call, 1, useTake, b, details)));
    reached(facts, inputs);
    return move(facts);
}

export function copied(fault: uint32): boolean {
    let stamps = new BodyStamps();
    let builder = new Builder(stamps.next());
    const site = new Origin(new Id<Node>(1), roleWritten);
    const type = new Id<TypeRow>(0);
    const scope = builder.root;
    const left = builder.input(type, ownedPassing, new SlotName("left", site));
    const right = builder.input(type, ownedPassing, new SlotName("right", site));
    const root = builder.statement(site);
    const enter = builder.point(new Enter());
    const statement = builder.statement(site);
    const call = builder.expression(site, type);
    let ops = new IdList<OperationRow>();
    const a = builder.expression(site, type);
    const ac = builder.temporary(type, scope);
    if (fault < 4 || fault >= 6) {
        const ap = builder.place(fault === 3 || fault === 7 ? right : left);
        if (fault >= 6) {
            const take = builder.point(new Acquire());
            builder.append(ops, site, new Move(ac, ap), take);
        } else {
            const ao = builder.point(new Observe());
            builder.append(ops, site, new Copy(ac, ap), ao);
        }
        const ar = builder.binding(left);
        const direct = builder.acquisition(null);
        const marked = fault === 8 ? null : fault === 9 ? enter : direct;
        if (fault === 10) {
            builder.point(new Acquire());
        }
        builder.endExpression(a, new Read(ar, marked));
    } else {
        const first = builder.expression(site, type);
        const value = new Id<Constant>(0);
        builder.point(new Observe());
        const test = builder.point(new Test());
        builder.endExpression(first, new Literal(value, null));
        const last = builder.expression(site, type);
        builder.point(new Observe());
        builder.endExpression(last, new Literal(value, null));
        const destination = builder.place(ac);
        const yes = builder.point(new Install());
        const no = fault === 5 ? builder.point(new Observe()) : builder.point(new Install());
        builder.append(ops, site, new Write(destination, value, null), yes);
        builder.append(ops, site, new Write(destination, value, null), no);
        const leftChild = new Child(first, ownedPassing, test, test, null);
        const rightChild = new Child(last, ownedPassing, yes, null, null);
        builder.endExpression(a, new ShortCircuit<Child>(leftChild, false, rightChild, new ArmInstalls(yes, no)));
    }
    const al = builder.loan(type, readPassing, scope);
    const first = builder.place(ac);
    if (fault === 11) {
        builder.point(new Acquire());
    }
    const aa = fault === 2 ? builder.point(new Observe()) : builder.point(new ProofOnly());
    builder.append(ops, site, new Borrow(al, first, readPassing, type), aa);
    const b = builder.expression(site, type);
    const bc = builder.temporary(type, scope);
    const bp = builder.place(right);
    const bo = builder.point(new Observe());
    builder.append(ops, site, new Copy(bc, bp), bo);
    const br = builder.binding(right);
    builder.endExpression(b, new Read(br, null));
    const bl = builder.loan(type, readPassing, scope);
    const second = builder.place(bc);
    const ba = builder.point(new ProofOnly());
    builder.append(ops, site, new Borrow(bl, second, readPassing, type), ba);
    const handoff = builder.point(new Handoff());
    const invoke = builder.point(new Invoke());
    let inputs = createList<Child>();
    appendRow(inputs, new Child(a, ownedPassing, handoff, null, null));
    appendRow(inputs, new Child(b, ownedPassing, handoff, null, null));
    const target = new Id<InstanceKey>(0);
    const one = fault === 1 ? bl : al;
    const two = fault === 1 ? al : bl;
    let argumentsList = new IdList<Taken>();
    argumentsList.append(builder.rows.taken.add(one));
    argumentsList.append(builder.rows.taken.add(two));
    const given = builder.rows.pool.run(argumentsList);
    const id = builder.append(ops, site, new Call(null, target, given), invoke);
    builder.endExpression(
        call,
        new CallExpression<Child, Target>(target, null, null, move(inputs), new CallPoints(handoff, invoke, null)),
    );
    const taken = builder.point(new Complete());
    builder.endStatement(statement, new Evaluate<Child>(new Child(call, ownedPassing, taken, null, null)));
    let children = createList<StatementRef>();
    appendRow(children, statement);
    const end = builder.point(new Complete());
    const owner = builder.scopeRef(scope);
    builder.endStatement(root, new Sequence(owner, move(children), enter, end));
    const block = builder.rows.block(ops);
    const verified = new Verified(move(builder).finish(block, null), copiedFacts(id, one, two));
    return validPoints(verified);
}

export function pattern(inclusive: boolean): boolean {
    let stamps = new BodyStamps();
    let builder = new Builder(stamps.next());
    const site = new Origin(new Id<Node>(1), roleWritten);
    const root = builder.statement(site);
    const enter = builder.point(new Enter());
    const statement = builder.statement(site);
    const index = new Id<Constant>(0);
    const length = new Id<Constant>(1);
    const limit = builder.expression(site, new Id<TypeRow>(0));
    builder.point(new Observe());
    builder.endExpression(limit, new Literal(length, null));
    const check = builder.point(new Check());
    let ops = new IdList<OperationRow>();
    const id = builder.append(ops, site, new Bound(index, length, inclusive ? through : below, true, false), check);
    builder.endStatement(
        statement,
        new PatternCheck<Child>(new Child(limit, ownedPassing, check, null, null), 0, check, null),
    );
    let children = createList<StatementRef>();
    appendRow(children, statement);
    const end = builder.point(new Complete());
    const owner = builder.scopeRef(builder.root);
    builder.endStatement(root, new Sequence(owner, move(children), enter, end));
    const block = builder.rows.block(ops);
    let facts = new Facts(neverFails);
    const details = new UseDetails(
        new None(),
        readPassing,
        new Run<Support, VerifiedPool>(0, 0),
        new Run<Start, VerifiedPool>(0, 0),
    );
    let inputs = new IdList<Use>();
    inputs.append(facts.uses.add(new Use(id, 0, useRead, index, details)));
    inputs.append(facts.uses.add(new Use(id, 1, useRead, length, details)));
    reached(facts, inputs);
    const verified = new Verified(move(builder).finish(block, null), move(facts));
    if (!validPoints(verified)) {
        return false;
    }
    const points = new PointUses(verified, new Fillers(verified.body));
    return points.takes(limit).count() === 1 && points.takes(limit).at(0).position === 1;
}

export function conditional(fault: uint32): boolean {
    let stamps = new BodyStamps();
    let builder = new Builder(stamps.next());
    const site = new Origin(new Id<Node>(1), roleWritten);
    const type = new Id<TypeRow>(0);
    const scope = builder.root;
    const left = builder.input(type, ownedPassing, new SlotName("left", site));
    const right = builder.input(type, ownedPassing, new SlotName("right", site));
    const root = builder.statement(site);
    const enter = builder.point(new Enter());
    const statement = builder.statement(site);
    const place = builder.expression(site, type);
    builder.point(new SelectPlace());
    const local = builder.binding(left);
    builder.endExpression(place, new Read(local, null));
    const selected = builder.point(new SelectPlace());
    const old = builder.point(new Observe());
    const previous = builder.temporary(type, scope);
    const destination = builder.place(left);
    builder.destination(destination);
    let ops = new IdList<OperationRow>();
    builder.append(ops, site, new Copy(previous, destination), old);
    const predicate = builder.place(fault === 2 ? right : previous);
    const test = builder.point(new Test());
    const value = builder.expression(site, type);
    const literal = new Id<Constant>(0);
    builder.point(new Observe());
    builder.endExpression(value, new Literal(literal, null));
    const activate = builder.point(new Activate());
    const install = builder.point(new Install());
    let changed = new IdList<OperationRow>();
    const target = fault === 3 ? builder.place(right) : destination;
    builder.append(changed, site, new Write(target, literal, null), install);
    const taken = builder.rows.block(changed);
    const kept = builder.rows.block(new IdList<OperationRow>());
    builder.append(ops, site, new Choose(predicate, taken, kept), test);
    const condition = new StoreCondition(old, fault === 4, test, fault !== 1);
    const lhs = new Child(place, ownedPassing, selected, null, null);
    const rhs = new Child(value, ownedPassing, activate, null, null);
    builder.endStatement(statement, new Store<Child>(lhs, rhs, new StorePoints(activate, install), condition, null));
    let children = createList<StatementRef>();
    appendRow(children, statement);
    const end = builder.point(new Complete());
    const owner = builder.scopeRef(scope);
    builder.endStatement(root, new Sequence(owner, move(children), enter, end));
    const block = builder.rows.block(ops);
    let facts = new Facts(neverFails);
    for (let i: uint32 = 0; i < 3; i += 1) {
        reached(facts, new IdList<Use>());
    }
    const verified = new Verified(move(builder).finish(block, null), move(facts));
    return validPoints(verified);
}

// A projection takes its selector through the temporary that observed the
// index. Its other bound operand comes from the implicit length invocation.
export function indexed(fault: uint32): boolean {
    let stamps = new BodyStamps();
    let builder = new Builder(stamps.next());
    const site = new Origin(new Id<Node>(1), roleWritten);
    const type = new Id<TypeRow>(0);
    const scope = builder.root;
    const list = builder.input(type, ownedPassing, new SlotName("list", site));
    const index = builder.input(type, ownedPassing, new SlotName("index", site));
    const root = builder.statement(site);
    const enter = builder.point(new Enter());
    const statement = builder.statement(site);
    let ops = new IdList<OperationRow>();
    const saved = builder.temporary(type, scope);
    const length = builder.temporary(type, scope);
    const receiver = builder.loan(type, readPassing, scope);
    const origin = builder.place(fault === 1 ? list : index);
    const address = builder.place(list);
    const subscript = builder.place(saved);
    const bound = builder.place(fault === 2 ? saved : length);
    const element = builder.expression(site, type);
    const base = builder.expression(site, type);
    builder.point(new SelectPlace());
    const listBinding = builder.binding(list);
    builder.endExpression(base, new Read(listBinding, null));
    const selector = builder.expression(site, type);
    const observe = builder.point(new Observe());
    if (fault !== 4) {
        builder.append(ops, site, new Copy(saved, origin), observe);
    }
    const indexBinding = builder.binding(index);
    builder.endExpression(selector, new Read(indexBinding, null));
    const acquire = builder.point(new Acquire());
    const invoke = builder.point(new Invoke());
    const check = builder.point(new Check());
    if (fault === 4) {
        builder.append(ops, site, new Copy(saved, origin), acquire);
    }
    builder.append(ops, site, new Borrow(receiver, address, readPassing, type), acquire);
    let args = new IdList<Taken>();
    args.append(builder.rows.taken.add(receiver));
    const given = builder.rows.pool.run(args);
    const target = new MachineTarget(new ListAction(fault === 3 ? listPop : listLen), type);
    builder.append(ops, site, new Call(length, target, given), invoke);
    const id = builder.append(
        ops,
        site,
        new Bound(subscript, bound, fault === 5 ? through : below, true, false),
        check,
    );
    const input = new Child(base, readPassing, acquire, null, null);
    const key = new Child(selector, ownedPassing, check, null, null);
    builder.endExpression(element, new Projection<Child>(input, new Element<Child>(key, check), null));
    const taken = builder.point(new Complete());
    builder.endStatement(statement, new Evaluate<Child>(new Child(element, ownedPassing, taken, null, null)));
    let children = createList<StatementRef>();
    appendRow(children, statement);
    const end = builder.point(new Complete());
    const owner = builder.scopeRef(scope);
    builder.endStatement(root, new Sequence(owner, move(children), enter, end));
    const block = builder.rows.block(ops);
    let facts = new Facts(neverFails);
    for (let i: uint32 = 0; i < id.position; i += 1) {
        reached(facts, new IdList<Use>());
    }
    const details = new UseDetails(
        new None(),
        readPassing,
        new Run<Support, VerifiedPool>(0, 0),
        new Run<Start, VerifiedPool>(0, 0),
    );
    let inputs = new IdList<Use>();
    inputs.append(facts.uses.add(new Use(id, 0, useRead, subscript, details)));
    inputs.append(facts.uses.add(new Use(id, 1, useRead, bound, details)));
    reached(facts, inputs);
    const verified = new Verified(move(builder).finish(block, null), move(facts));
    return validPoints(verified);
}

function insertionFacts(call: OperationId, list: SlotId, index: Taken, item: Id<Constant>): Facts {
    let facts = new Facts(neverFails);
    for (let i: uint32 = 0; i < call.position; i += 1) {
        reached(facts, new IdList<Use>());
    }
    const loans = new Run<Support, VerifiedPool>(0, 0);
    const starts = new Run<Start, VerifiedPool>(0, 0);
    const receiver = new UseDetails(new Callee(), mutablePassing, loans, starts);
    const value = new UseDetails(new Callee(), ownedPassing, loans, starts);
    let inputs = new IdList<Use>();
    inputs.append(facts.uses.add(new Use(call, 0, useTake, list, receiver)));
    inputs.append(facts.uses.add(new Use(call, 1, useTake, index, value)));
    inputs.append(facts.uses.add(new Use(call, 2, useTake, item, value)));
    reached(facts, inputs);
    return move(facts);
}

export function inserted(fault: uint32): boolean {
    let stamps = new BodyStamps();
    let builder = new Builder(stamps.next());
    const site = new Origin(new Id<Node>(1), roleWritten);
    const type = new Id<TypeRow>(0);
    const scope = builder.root;
    const list = builder.input(type, ownedPassing, new SlotName("list", site));
    const other = builder.input(type, ownedPassing, new SlotName("other", site));
    const variable = builder.input(type, ownedPassing, new SlotName("index", site));
    const root = builder.statement(site);
    const enter = builder.point(new Enter());
    const statement = builder.statement(site);
    let ops = new IdList<OperationRow>();
    const saved = builder.loan(type, mutablePassing, scope);
    const receiver = builder.loan(type, readPassing, scope);
    const length = builder.temporary(type, scope);
    const call = builder.expression(site, type);
    const base = builder.expression(site, type);
    const borrow = builder.point(new Acquire());
    const address = builder.place(list);
    builder.append(ops, site, new Borrow(saved, address, mutablePassing, type), borrow);
    const binding = builder.binding(list);
    builder.endExpression(base, new Read(binding, borrow));
    const selector = builder.expression(site, type);
    builder.point(new Observe());
    const zero = new Id<Constant>(0);
    const one = new Id<Constant>(1);
    const dynamic = fault === 8 || fault === 9;
    if (dynamic) {
        const input = builder.binding(variable);
        builder.endExpression(selector, new Read(input, null));
    } else {
        builder.endExpression(selector, new Literal(zero, null));
    }
    const value = builder.expression(site, type);
    builder.point(new Observe());
    builder.endExpression(value, new Literal(one, null));
    const acquire = builder.point(new ProofOnly());
    const count = builder.point(new Invoke());
    const check = builder.point(new Check());
    const handoff = builder.point(new Handoff());
    const invoke = builder.point(new Invoke());
    const step = builder.rows.steps.add(new TargetStep(type));
    const path = builder.rows.pool.single(step);
    const place = builder.rows.places.add(new Place(fault === 1 ? other : saved, path, type));
    builder.append(ops, site, new Borrow(receiver, place, readPassing, type), acquire);
    const loan = builder.rows.taken.add(fault === 5 ? saved : receiver);
    const len = new MachineTarget(
        new ListAction(fault === 6 ? listPop : listLen),
        fault === 7 ? new Id<TypeRow>(1) : type,
    );
    const arg = builder.rows.pool.single(loan);
    const limit = builder.place(fault === 3 ? variable : length);
    const index: Operand = dynamic ? builder.place(fault === 9 ? other : variable) : fault === 2 ? one : zero;
    const bound = new Bound(index, limit, fault === 4 ? below : through, true, false);
    if (fault === 10) {
        builder.append(ops, site, bound, check);
    }
    builder.append(ops, site, new Call(length, len, arg), fault === 11 ? invoke : count);
    if (fault !== 10) {
        builder.append(ops, site, bound, check);
    }
    const target = new MachineTarget(new ListAction(listInsert), type);
    const position: Taken = dynamic ? variable : zero;
    let args = new IdList<Taken>();
    args.append(builder.rows.taken.add(saved));
    args.append(builder.rows.taken.add(position));
    args.append(builder.rows.taken.add(one));
    const given = builder.rows.pool.run(args);
    const id = builder.append(ops, site, new Call(null, target, given), invoke);
    let inputs = createList<Child>();
    appendRow(inputs, new Child(base, mutablePassing, handoff, null, null));
    appendRow(inputs, new Child(selector, ownedPassing, handoff, null, null));
    appendRow(inputs, new Child(value, ownedPassing, handoff, null, null));
    builder.endExpression(
        call,
        new CallExpression<Child, Target>(target, null, null, move(inputs), new CallPoints(handoff, invoke, check)),
    );
    const taken = builder.point(new Complete());
    builder.endStatement(statement, new Evaluate<Child>(new Child(call, ownedPassing, taken, null, null)));
    let children = createList<StatementRef>();
    appendRow(children, statement);
    const end = builder.point(new Complete());
    const owner = builder.scopeRef(scope);
    builder.endStatement(root, new Sequence(owner, move(children), enter, end));
    const block = builder.rows.block(ops);
    const verified = new Verified(move(builder).finish(block, null), insertionFacts(id, saved, position, one));
    return validPoints(verified);
}

function observedFacts(id: OperationId, place: PlaceId, observed: SlotId | null): Facts {
    let facts = new Facts(neverFails);
    for (let i: uint32 = 0; i < id.position; i += 1) {
        let values = new IdList<Use>();
        if (observed !== null && i + 1 === id.position) {
            const target = new UseDetails(
                place,
                ownedPassing,
                new Run<Support, VerifiedPool>(0, 0),
                new Run<Start, VerifiedPool>(0, 0),
            );
            values.append(facts.uses.add(new Use(new Id<OperationRow>(i), 0, useTake, observed, target)));
        }
        reached(facts, values);
    }
    const details = new UseDetails(
        new None(),
        readPassing,
        new Run<Support, VerifiedPool>(0, 0),
        new Run<Start, VerifiedPool>(0, 0),
    );
    let inputs = new IdList<Use>();
    inputs.append(facts.uses.add(new Use(id, 0, useRead, place, details)));
    reached(facts, inputs);
    return move(facts);
}

export function decisionInput(fault: uint32): boolean {
    let stamps = new BodyStamps();
    let builder = new Builder(stamps.next());
    const site = new Origin(new Id<Node>(1), roleWritten);
    const type = new Id<TypeRow>(0);
    const source = builder.input(type, ownedPassing, new SlotName("flag", site));
    const other = builder.input(type, ownedPassing, new SlotName("other", site));
    const scope = builder.root;
    const observed = builder.temporary(type, scope);
    const saved = builder.temporary(type, scope);
    const from = builder.place(fault === 1 ? other : source);
    const test = builder.place(saved);
    const root = builder.statement(site);
    const enter = builder.point(new Enter());
    const branch = builder.statement(site);
    let ops = new IdList<OperationRow>();
    const value = builder.expression(site, type);
    const read = builder.point(new Observe());
    builder.append(ops, site, new Copy(observed, from), read);
    const decision = builder.decision();
    const binding = builder.binding(source);
    builder.endExpression(value, new Read(binding, null));
    const install = fault === 2 ? builder.point(new Observe()) : builder.point(new Install());
    if (fault !== 3) {
        builder.append(ops, site, new Write(test, observed, null), install);
    }
    const yes = builder.statement(site);
    const first = builder.point(new Enter());
    if (fault === 3) {
        const foreign = builder.point(new Install());
        builder.append(ops, site, new Write(test, observed, null), foreign);
    }
    const last = builder.point(new Complete());
    const owner = builder.scopeRef(scope);
    builder.endStatement(yes, new Sequence(owner, createList<StatementRef>(), first, last));
    const empty = builder.rows.block(new IdList<OperationRow>());
    const id = builder.append(ops, site, new Choose(test, empty, empty), decision);
    const input = new Child(value, ownedPassing, fault === 4 ? decision : install, decision, null);
    builder.endStatement(branch, new Branch<Child>(input, yes, null));
    let children = createList<StatementRef>();
    appendRow(children, branch);
    const end = builder.point(new Complete());
    builder.endStatement(root, new Sequence(owner, move(children), enter, end));
    const block = builder.rows.block(ops);
    const verified = new Verified(move(builder).finish(block, null), observedFacts(id, test, observed));
    return validPoints(verified);
}

function produced(builder: mut<Builder>, ops: mut<IdList<OperationRow>>, slot: SlotId, index: uint32): ExpressionRef {
    const site = new Origin(new Id<Node>(index), roleWritten);
    const call = builder.expression(site, new Id<TypeRow>(0));
    const handoff = builder.point(new Handoff());
    const invoke = builder.point(new Invoke());
    const target = new Id<InstanceKey>(index);
    const args = builder.rows.pool.run(new IdList<Taken>());
    builder.append(ops, site, new Call(slot, target, args), invoke);
    builder.endExpression(
        call,
        new CallExpression<Child, Target>(
            target,
            null,
            null,
            createList<Child>(),
            new CallPoints(handoff, invoke, null),
        ),
    );
    return call;
}

export function orderedArguments(reverse: boolean, early: boolean): boolean {
    let stamps = new BodyStamps();
    let builder = new Builder(stamps.next());
    const site = new Origin(new Id<Node>(0), roleWritten);
    const type = new Id<TypeRow>(0);
    const scope = builder.root;
    const root = builder.statement(site);
    const enter = builder.point(new Enter());
    const statement = builder.statement(site);
    const call = builder.expression(site, type);
    const first = builder.temporary(type, scope);
    const second = builder.temporary(type, scope);
    let ops = new IdList<OperationRow>();
    const a = produced(builder, ops, first, 1);
    const b = produced(builder, ops, second, 2);
    const handoff = builder.point(new Handoff());
    const invoke = builder.point(new Invoke());
    const target = new Id<InstanceKey>(0);
    let args = new IdList<Taken>();
    args.append(builder.rows.taken.add(first));
    args.append(builder.rows.taken.add(second));
    const given = builder.rows.pool.run(args);
    const id = builder.append(ops, site, new Call(null, target, given), invoke);
    let inputs = createList<Child>();
    appendRow(inputs, new Child(reverse ? b : a, ownedPassing, early ? invoke : handoff, null, null));
    appendRow(inputs, new Child(reverse ? a : b, ownedPassing, handoff, null, null));
    builder.endExpression(
        call,
        new CallExpression<Child, Target>(target, null, null, move(inputs), new CallPoints(handoff, invoke, null)),
    );
    const done = builder.point(new Complete());
    builder.endStatement(statement, new Evaluate<Child>(new Child(call, ownedPassing, done, null, null)));
    let children = createList<StatementRef>();
    appendRow(children, statement);
    const end = builder.point(new Complete());
    const owner = builder.scopeRef(scope);
    builder.endStatement(root, new Sequence(owner, move(children), enter, end));
    const block = builder.rows.block(ops);
    let facts = new Facts(neverFails);
    reached(facts, new IdList<Use>());
    reached(facts, new IdList<Use>());
    const details = new UseDetails(
        new Callee(),
        ownedPassing,
        new Run<Support, VerifiedPool>(0, 0),
        new Run<Start, VerifiedPool>(0, 0),
    );
    let uses = new IdList<Use>();
    uses.append(facts.uses.add(new Use(id, 0, useTake, first, details)));
    uses.append(facts.uses.add(new Use(id, 1, useTake, second, details)));
    reached(facts, uses);
    const verified = new Verified(move(builder).finish(block, null), move(facts));
    const points = new PointUses(verified, new Fillers(verified.body));
    return points.valid;
}

export function coalesced(fault: uint32): boolean {
    let stamps = new BodyStamps();
    let builder = new Builder(stamps.next());
    const site = new Origin(new Id<Node>(1), roleWritten);
    const type = new Id<TypeRow>(0);
    const source = builder.input(type, ownedPassing, new SlotName("value", site));
    const other = builder.input(type, ownedPassing, new SlotName("other", site));
    const scope = builder.root;
    const moved = fault >= 7;
    const held = moved ? builder.temporary(type, scope) : builder.loan(type, readPassing, scope);
    const result = builder.temporary(type, scope);
    const root = builder.statement(site);
    const enter = builder.point(new Enter());
    const statement = builder.statement(site);
    const coalesce = builder.expression(site, type);
    const left = builder.expression(site, type);
    let ops = new IdList<OperationRow>();
    const acquire = builder.point(new Acquire());
    const from = builder.place(fault === 1 || fault === 8 ? other : source);
    if (moved) {
        builder.append(ops, site, new Move(held, from), acquire);
    } else {
        builder.append(ops, site, new Borrow(held, from, readPassing, type), acquire);
    }
    const observe = builder.point(new Observe());
    const step = builder.rows.steps.add(new TargetStep(type));
    const path = builder.rows.pool.single(step);
    const target = builder.rows.places.add(new Place(fault === 2 ? other : held, path, type));
    const arms = builder.rows.pool.single(type);
    const place = moved || fault === 3 ? builder.place(held) : target;
    const presence = new Presence(result, place, arms, null, type);
    if (fault === 4) {
        builder.append(ops, site, presence, observe);
    }
    const decision = builder.decision();
    const binding = builder.binding(source);
    builder.endExpression(left, new Read(binding, acquire));
    const question = builder.point(new Observe());
    if (fault !== 4) {
        builder.append(ops, site, presence, question);
    }
    const right = builder.expression(site, type);
    builder.point(new Observe());
    builder.endExpression(right, new Literal(new Id<Constant>(0), null));
    const complete = builder.point(new Complete());
    const empty = builder.rows.block(new IdList<OperationRow>());
    const test = builder.place(fault === 5 ? other : result);
    const id = builder.append(ops, site, new Choose(test, empty, empty), decision);
    const a = new Child(
        left,
        moved && fault !== 9 ? ownedPassing : fault === 6 ? mutablePassing : readPassing,
        decision,
        decision,
        null,
    );
    const b = new Child(right, ownedPassing, complete, null, null);
    builder.endExpression(coalesce, new Coalesce<Child>(a, b, null, new ArmInstalls(null, null)));
    const finish = builder.point(new Complete());
    builder.endStatement(statement, new Evaluate<Child>(new Child(coalesce, ownedPassing, finish, null, null)));
    let children = createList<StatementRef>();
    appendRow(children, statement);
    const end = builder.point(new Complete());
    const owner = builder.scopeRef(scope);
    builder.endStatement(root, new Sequence(owner, move(children), enter, end));
    const block = builder.rows.block(ops);
    const verified = new Verified(move(builder).finish(block, null), observedFacts(id, test, null));
    return validPoints(verified);
}

export function oldValue(fault: uint32): boolean {
    let stamps = new BodyStamps();
    let builder = new Builder(stamps.next());
    const site = new Origin(new Id<Node>(1), roleWritten);
    const type = new Id<TypeRow>(0);
    const source = builder.input(type, ownedPassing, new SlotName("value", site));
    const scope = builder.root;
    const observed = builder.temporary(type, scope);
    const unrelated = builder.temporary(type, scope);
    const from = builder.place(source);
    const root = builder.statement(site);
    const enter = builder.point(new Enter());
    const statement = builder.statement(site);
    const scalar = builder.expression(site, type);
    let ops = new IdList<OperationRow>();
    const old = fault === 2 ? builder.point(new Acquire()) : builder.point(new Observe());
    const id = builder.append(ops, site, new Copy(observed, from), old);
    const left = builder.expression(site, type);
    builder.point(new Observe());
    const binding = builder.binding(fault === 1 ? unrelated : fault === 4 ? source : observed);
    builder.endExpression(left, new Read(binding, null));
    const literal = new Id<Constant>(0);
    const right = builder.expression(site, type);
    builder.point(new Observe());
    builder.endExpression(right, new Literal(literal, null));
    const compute = builder.point(new Observe());
    const sum = builder.temporary(type, scope);
    const operand = builder.place(fault === 5 ? unrelated : observed);
    const add = new NumericOperation(opAdd, domainInt32, modeWrapping);
    const computation = builder.append(ops, site, new Arithmetic(sum, add, operand, literal, false), compute);
    const a = new Child(left, ownedPassing, old, null, null);
    const b = new Child(right, ownedPassing, compute, null, null);
    builder.endExpression(scalar, new Scalar<Child>(a, add, b, compute));
    const taken = builder.point(new Complete());
    builder.endStatement(statement, new Evaluate<Child>(new Child(scalar, ownedPassing, taken, null, null)));
    let children = createList<StatementRef>();
    appendRow(children, statement);
    const end = builder.point(new Complete());
    const owner = builder.scopeRef(scope);
    builder.endStatement(root, new Sequence(owner, move(children), enter, end));
    const block = builder.rows.block(ops);
    const used = fault === 3 ? operand : from;
    let facts = observedFacts(id, used, null);
    const details = new UseDetails(
        new None(),
        readPassing,
        new Run<Support, VerifiedPool>(0, 0),
        new Run<Start, VerifiedPool>(0, 0),
    );
    let uses = new IdList<Use>();
    uses.append(facts.uses.add(new Use(computation, 0, useRead, operand, details)));
    const rightValue = fault === 6 ? new Id<Constant>(1) : literal;
    uses.append(facts.uses.add(new Use(computation, 1, useRead, rightValue, details)));
    reached(facts, uses);
    const verified = new Verified(move(builder).finish(block, null), move(facts));
    return validPoints(verified);
}

export function groupedOperands(array: boolean, fault: uint32): boolean {
    let stamps = new BodyStamps();
    let builder = new Builder(stamps.next());
    const site = new Origin(new Id<Node>(0), roleWritten);
    const type = new Id<TypeRow>(0);
    const scope = builder.root;
    const root = builder.statement(site);
    const enter = builder.point(new Enter());
    const statement = builder.statement(site);
    const group = builder.expression(site, type);
    const first = builder.temporary(type, scope);
    const second = builder.temporary(type, scope);
    const result = builder.temporary(type, scope);
    let ops = new IdList<OperationRow>();
    const a = produced(builder, ops, first, 1);
    const b = produced(builder, ops, second, 2);
    const left = builder.point(new Install());
    const right = builder.point(new Install());
    const consume = builder.point(new Complete());
    const handoff = builder.point(new Handoff());
    let args = new IdList<Taken>();
    args.append(builder.rows.taken.add(first));
    if (fault !== 1) {
        args.append(builder.rows.taken.add(second));
    }
    const given = builder.rows.pool.run(args);
    const x = new Child(a, ownedPassing, array ? left : handoff, null, null);
    const y = new Child(b, ownedPassing, array ? right : handoff, null, null);
    const id = array
        ? builder.append(ops, site, new ArrayBuild(result, type, given), consume)
        : builder.append(ops, site, new Join(result, given), consume);
    if (array) {
        const receiver = builder.binding(fault === 5 ? first : result);
        let parts = createList<ConstructionPart<Child>>();
        appendRow<ConstructionPart<Child>>(parts, new Initializer<Child>(0, x, left));
        appendRow<ConstructionPart<Child>>(parts, new Initializer<Child>(1, y, right));
        builder.endExpression(group, new Construct<Child>(receiver, move(parts), consume));
    } else {
        let inputs = createList<Child>();
        appendRow(inputs, x);
        appendRow(inputs, y);
        builder.endExpression(group, new Interpolate<Child>(move(inputs)));
    }
    const done = builder.point(new Complete());
    builder.endStatement(statement, new Evaluate<Child>(new Child(group, ownedPassing, done, null, null)));
    let children = createList<StatementRef>();
    appendRow(children, statement);
    const end = builder.point(new Complete());
    const owner = builder.scopeRef(scope);
    builder.endStatement(root, new Sequence(owner, move(children), enter, end));
    const block = builder.rows.block(ops);
    let facts = new Facts(neverFails);
    reached(facts, new IdList<Use>());
    reached(facts, new IdList<Use>());
    const details = new UseDetails(
        array ? result : new None(),
        ownedPassing,
        new Run<Support, VerifiedPool>(0, 0),
        new Run<Start, VerifiedPool>(0, 0),
    );
    let uses = new IdList<Use>();
    uses.append(facts.uses.add(new Use(id, 0, useTake, fault === 2 ? second : first, details)));
    if (fault !== 3) {
        uses.append(facts.uses.add(new Use(id, 1, useTake, fault === 2 ? first : second, details)));
    }
    if (fault === 4) {
        uses.append(facts.uses.add(new Use(id, 2, useTake, first, details)));
    }
    reached(facts, uses);
    const verified = new Verified(move(builder).finish(block, null), move(facts));
    const points = new PointUses(verified, new Fillers(verified.body));
    if (!points.valid || fault !== 0) {
        return points.valid;
    }
    return (
        points.takes(a).count() === 1 &&
        points.takes(a).at(0).position === 0 &&
        points.takes(b).count() === 1 &&
        points.takes(b).at(0).position === 1
    );
}
