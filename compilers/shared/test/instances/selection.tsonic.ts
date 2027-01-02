import { Arena } from "../../src/base/identity/arena.js";
import { Id } from "../../src/base/identity/id.js";
import { IdList } from "../../src/base/identity/list.js";
import type { BodyRows, Branch as TemplateBranch } from "../../src/core/bodies/body.js";
import { Builder } from "../../src/core/bodies/builder.js";
import { type ExpressionKind, FunctionValue, Literal, Read } from "../../src/core/bodies/expressions.js";
import { Child, type Pause, type OpenScalar, type OpenQuotation } from "../../src/core/bodies/links.js";
import {
    Arm,
    ArmRoute,
    Choose as Switch,
    Branch,
    Evaluate,
    Handler,
    PatternCheck,
    Protected,
    ProtectedOffers,
    ProtectedParts,
    Store,
    StorePoints,
    StoreCondition,
    Sequence,
    type StatementKind,
} from "../../src/core/bodies/statements.js";
import {
    Activate,
    BodyStamps,
    ExpressionRef,
    Check,
    Install,
    SelectPlace,
    Complete,
    Enter,
    Observe,
    Test as TestPoint,
    type Point,
    StatementRef,
} from "../../src/core/bodies/structure.js";
import { Ways } from "../../src/core/bodies/ways.js";
import { Copy, Write } from "../../src/core/operations/transfer.js";
import type { Target } from "../../src/core/operations/call.js";
import { SlotName } from "../../src/core/storage/slot.js";
import { below, Bound } from "../../src/core/operations/compute.js";
import { Choose, Handler as Catch, Finalizer, Protect } from "../../src/core/operations/control.js";
import type { OperationId, OperationRow } from "../../src/core/operations/operation.js";
import { Block } from "../../src/core/storage/block.js";
import { type Constant, type ConstantId, ScalarConstant } from "../../src/core/storage/constant.js";
import type { ClosureKey } from "../../src/core/storage/key.js";
import { Origin, roleWritten } from "../../src/core/storage/origin.js";
import { type DirectRows, Run } from "../../src/core/storage/run.js";
import { Counter } from "../../src/diagnostics/counter.js";
import { budgetWork } from "../../src/diagnostics/dimensions.js";
import { Reports } from "../../src/diagnostics/reports.js";
import { active } from "../../src/instances/active.js";
import { allOf, Kept } from "../../src/instances/retention/kept.js";
import { tidy } from "../../src/instances/tidy.js";
import { Uses } from "../../src/instances/retention/uses.js";
import { Code, Part, References, select } from "../../src/instances/part.js";
import { type Division, type Question } from "../../src/instances/question.js";
import { type borrow, is, move, type mut, type uint32 } from "../../src/platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../src/platform/list.js";
import { AnalysisLimits, EvaluationLimits, ProjectLimits, SourceLimits } from "../../src/source/limits.js";
import type { Node } from "../../src/syntax/nodes/node.js";
import { Scalar } from "../../src/types/domains/value.js";
import { ownedPassing, type TypeId, type TypeRow } from "../../src/types/rows/type-rows.js";

// The decision is a constant in the proof. No closed type can answer on its behalf.
class LiteralOnly implements Question {
    closed(): boolean {
        return false;
    }
    test(
        this: mut<LiteralOnly>,
        _rows: BodyRows,
        _id: OperationId,
        _left: TypeId | null,
        _reports: mut<Reports>,
    ): Division | null {
        return null;
    }
    term(this: mut<LiteralOnly>, _term: TypeId, _reports: mut<Reports>): Scalar | string | null {
        return null;
    }
    field(_type: TypeId, _position: uint32): string {
        return "";
    }
    single(this: mut<LiteralOnly>, _type: TypeId, _reports: mut<Reports>): boolean {
        return false;
    }
    close(this: mut<LiteralOnly>, _type: TypeId, _reports: mut<Reports>): TypeId | null {
        return null;
    }
    union(this: mut<LiteralOnly>, _left: TypeId, _right: TypeId, _reports: mut<Reports>): TypeId | null {
        return null;
    }
    common(this: mut<LiteralOnly>, _path: TypeId, end: TypeId, _reports: mut<Reports>): TypeId {
        return end;
    }
    admit(_work: uint32, _reports: mut<Reports>): boolean {
        return true;
    }
}

function budget(): Reports {
    const limits = new ProjectLimits(
        new SourceLimits(10, 100, 100, 10),
        new AnalysisLimits(32, 10000, 100),
        new EvaluationLimits(1000, 1000, 1000),
    );
    return new Reports(limits, new Counter(budgetWork, 10000));
}

function at(): Origin {
    return new Origin(new Id<Node>(1), roleWritten);
}

function arm(builder: mut<Builder>, index: uint32): StatementRef {
    const statement = builder.statement(at());
    const type = new Id<TypeRow>(index);
    const value = builder.expression(at(), type);
    const take = builder.point(new Observe());
    builder.endExpression(value, new FunctionValue<Child>(new Id<ClosureKey>(index), createList<Child>(), take));
    builder.endStatement(statement, new Evaluate<Child>(new Child(value, ownedPassing, take, null, null)));
    return statement;
}

function outer(stamps: mut<BodyStamps>, flag: ConstantId): Code {
    let builder = new Builder(stamps.next());
    const scope = builder.scopeRef(builder.root);
    const root = builder.statement(at());
    const start = builder.point(new Enter());
    const branch = builder.statement(at());
    const value = builder.expression(at(), new Id<TypeRow>(0));
    const take = builder.point(new Observe());
    const decision = builder.decision();
    builder.endExpression(value, new Literal(flag, null));
    const yes = arm(builder, 1);
    const no = arm(builder, 2);
    const none = new Block(0, 0);
    let operations = new IdList<OperationRow>();
    builder.append(operations, at(), new Choose(flag, none, none), decision);
    builder.endStatement(branch, new Branch<Child>(new Child(value, ownedPassing, take, decision, null), yes, no));
    let children = createList<StatementRef>();
    appendRow(children, branch);
    const end = builder.point(new Complete());
    builder.endStatement(root, new Sequence(scope, move(children), start, end));
    let ways = new Ways();
    ways.add(false, true, 0);
    const block = builder.rows.block(operations);
    return new Code(move(builder).finish(block, null), move(ways), createList<TemplateBranch>(), null);
}

function arrow(stamps: mut<BodyStamps>, id: ConstantId): Code {
    let builder = new Builder(stamps.next());
    const scope = builder.scopeRef(builder.root);
    const root = builder.statement(at());
    const start = builder.point(new Enter());
    const statement = builder.statement(at());
    const value = builder.expression(at(), new Id<TypeRow>(0));
    const take = builder.point(new Observe());
    builder.endExpression(value, new Literal(id, null));
    builder.endStatement(statement, new Evaluate<Child>(new Child(value, ownedPassing, take, null, null)));
    let children = createList<StatementRef>();
    appendRow(children, statement);
    const end = builder.point(new Complete());
    builder.endStatement(root, new Sequence(scope, move(children), start, end));
    return new Code(move(builder).finish(new Block(0, 0), null), new Ways(), createList<TemplateBranch>(), null);
}

// All sites have the same origin. Both arms have empty proof blocks.
// Only the selected arm's typed function value can reach its arrow and that arrow's constant.
export function selected(yes: boolean): boolean {
    let stamps = new BodyStamps();
    let constants = new Arena<Constant>();
    const type = new Id<TypeRow>(0);
    const flag = constants.add(new ScalarConstant(type, Scalar.logical(yes)));
    let bodies = createList<Code>();
    appendRow(bodies, outer(stamps, flag));
    let keys = new IdList<ClosureKey>();
    for (let i: uint32 = 1; i <= 2; i += 1) {
        keys.append(new Id<ClosureKey>(i));
        const id = constants.add(new ScalarConstant(type, Scalar.logical(i === 1)));
        appendRow(bodies, arrow(stamps, id));
    }
    const template = new Part(move(bodies), move(keys), new References());
    let reports = budget();
    let question = new LiteralOnly();
    const selection = select(question, template, template.closures, constants, reports, null);
    if (selection === null || !selection.changed) {
        return false;
    }
    const range = new Run<Constant, DirectRows>(0, constants.count());
    const kept = selection.part(template, template.closures, constants, range, stamps);
    const expected: uint32 = yes ? 1 : 2;
    const tree = kept.body(0).structure();
    return (
        kept.count() === 2 &&
        kept.closures.count() === 1 &&
        kept.closures.at(0).position === expected &&
        rowCount(tree.expressions) === 1 &&
        rowAt(tree.expressions, 0).type.position === expected &&
        rowCount(tree.links) === 0 &&
        kept.ways(0).count() === 0 &&
        kept.references.constants.count() === 1 &&
        kept.references.constants.at(0).position === expected &&
        kept.body(1).structure().owner.serial > tree.owner.serial
    );
}

function empty(builder: mut<Builder>): StatementRef {
    const scope = builder.scopeRef(builder.root);
    const statement = builder.statement(at());
    const start = builder.point(new Enter());
    const end = builder.point(new Complete());
    builder.endStatement(statement, new Sequence(scope, createList<StatementRef>(), start, end));
    return statement;
}

function protectedCode(stamps: mut<BodyStamps>, cleanup: boolean): Code {
    let builder = new Builder(stamps.next());
    const parent = builder.root;
    const scope = builder.scopeRef(parent);
    const root = builder.statement(at());
    const start = builder.point(new Enter());
    const guard = builder.statement(at());
    const body = empty(builder);
    const handler = empty(builder);
    const finalizer = cleanup ? empty(builder) : null;
    const after = builder.point(new Complete());
    const type = new Id<TypeRow>(1);
    const exception = builder.temporary(type, parent);
    const error = builder.binding(exception);
    const none = new Block(0, 0);
    const last = cleanup ? new Finalizer(builder.temporary(type, parent), none) : null;
    let ids = new IdList<OperationRow>();
    builder.append(ids, at(), new Protect(none, new Catch(exception, none), last), after);
    const parts = new ProtectedParts(
        body,
        new Handler(error, handler),
        finalizer,
        last === null ? null : builder.binding(last.pending),
    );
    builder.endStatement(guard, new Protected(parts, new ProtectedOffers(false, false), after));
    let children = createList<StatementRef>();
    appendRow(children, guard);
    const end = builder.point(new Complete());
    builder.endStatement(root, new Sequence(scope, move(children), start, end));
    const block = builder.rows.block(ids);
    let ways = new Ways();
    ways.add(false, true, 0);
    return new Code(move(builder).finish(block, null), move(ways), createList<TemplateBranch>(), null);
}

export function quiet(cleanup: boolean): boolean {
    let stamps = new BodyStamps();
    const code = protectedCode(stamps, cleanup);
    let question = new LiteralOnly();
    const constants = new Arena<Constant>();
    let reports = budget();
    const kept = active(question, code.body, code.ways, constants, reports, null);
    if (kept === null) {
        return false;
    }
    const uses = new Uses(code.body, kept);
    const body = tidy(code.body, kept, uses, stamps, null);
    const tree = body.structure();
    const root: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, 0).kind;
    if (!is<Sequence>(root) || rowCount(root.children) !== 1 || rowAt(root.children, 0).position !== 1) {
        return false;
    }
    const next: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, 1).kind;
    if (!cleanup) {
        return (
            is<Sequence>(next) &&
            rowCount(tree.statements) === 2 &&
            rowCount(tree.bindings) === 0 &&
            rowCount(tree.links) === 0 &&
            body.root.count === 0
        );
    }
    if (!is<Protected>(next)) {
        return false;
    }
    const last = next.finalizer;
    const op = body.rows.operations.at(new Id<OperationRow>(0)).operation;
    return (
        last !== null &&
        last.position === 3 &&
        last.owner.serial === tree.owner.serial &&
        next.handler === null &&
        next.body.position === 2 &&
        rowCount(tree.statements) === 4 &&
        rowCount(tree.links) === 1 &&
        rowCount(tree.bindings) === 1 &&
        is<Protect>(op) &&
        op.handler === null &&
        op.finalizer !== null
    );
}

// The dynamic key must still short circuit the second key. When the second test is a guard
// the same proof has the opposite successor. Both the failed and default destinations are empty.
function labels(
    stamps: mut<BodyStamps>,
    flag: ConstantId,
    guard: boolean,
    effect: boolean,
    key: ConstantId | null,
): Code {
    let builder = new Builder(stamps.next());
    const type = new Id<TypeRow>(0);
    const input = builder.input(type, ownedPassing, new SlotName("x", at()));
    const place = builder.place(input);
    const binding = builder.binding(input);
    const proof = builder.root;
    const scope = builder.scopeRef(proof);
    const root = builder.statement(at());
    const start = builder.point(new Enter());
    const statement = builder.statement(at());
    const value = builder.expression(at(), type);
    const take = builder.point(new Observe());
    builder.endExpression(value, new Read(binding, null));
    const subject = new Child(value, ownedPassing, take, null, null);
    const dynamic = builder.expression(at(), type);
    const first = builder.decision();
    builder.endExpression(dynamic, new Read(binding, null));
    let keys = createList<Child>();
    appendRow(keys, new Child(dynamic, ownedPassing, first, first, null));
    let later = new IdList<OperationRow>();
    let ways = new Ways();
    const test = builder.expression(at(), type);
    const observed = builder.point(new Observe());
    if (effect) {
        const copy = builder.temporary(type, proof);
        builder.append(later, at(), new Copy(copy, place), observed);
        ways.add(false, true, 0);
    }
    const second = builder.decision();
    builder.endExpression(test, new Literal(flag, null));
    const last = new Child(test, ownedPassing, observed, second, null);
    const none = new Block(0, 0);
    builder.append(later, at(), new Choose(flag, none, none), second);
    ways.add(false, true, 0);
    const next = builder.rows.block(later);
    let operations = new IdList<OperationRow>();
    builder.append(operations, at(), new Choose(place, guard ? next : none, guard ? none : next), first);
    ways.add(false, true, 0);
    if (!guard) {
        appendRow(keys, last);
    }
    const body = empty(builder);
    const miss = empty(builder);
    let arms = createList<Arm<Child>>();
    if (key !== null) {
        let constants = createList<ConstantId>();
        appendRow(constants, key);
        appendRow(constants, flag);
        appendRow(
            arms,
            new Arm<Child>(move(keys), null, new ArmRoute(null, body), move(constants), createList<Point>()),
        );
    } else {
        appendRow(arms, new Arm<Child>(move(keys), guard ? last : null, new ArmRoute(null, body), null, null));
    }
    builder.endStatement(statement, new Switch<Child>(subject, move(arms), miss));
    let children = createList<StatementRef>();
    appendRow(children, statement);
    const end = builder.point(new Complete());
    builder.endStatement(root, new Sequence(scope, move(children), start, end));
    const block = builder.rows.block(operations);
    return new Code(move(builder).finish(block, null), move(ways), createList<TemplateBranch>(), null);
}

export function labelConstants(effect: boolean): boolean {
    let stamps = new BodyStamps();
    let constants = new Arena<Constant>();
    const type = new Id<TypeRow>(0);
    constants.add(new ScalarConstant(type, Scalar.logical(false)));
    const fallback = constants.add(new ScalarConstant(type, Scalar.logical(false)));
    const flag = constants.add(new ScalarConstant(type, Scalar.logical(false)));
    const key = constants.add(new ScalarConstant(type, Scalar.logical(true)));
    let bodies = createList<Code>();
    appendRow(bodies, labels(stamps, flag, false, effect, key));
    const template = new Part(move(bodies), new IdList<ClosureKey>(), new References());
    let reports = budget();
    let question = new LiteralOnly();
    const selection = select(question, template, template.closures, constants, reports, null);
    if (selection === null || !selection.changed) {
        return false;
    }
    const range = new Run<Constant, DirectRows>(1, 3);
    const kept = selection.part(template, template.closures, constants, range, stamps);
    const tree = kept.body(0).structure();
    const op: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, 1).kind;
    if (!is<Switch<Child>>(op) || rowCount(op.arms) !== 1) {
        return false;
    }
    const arm = rowAt(op.arms, 0);
    const matches: borrow<List<ConstantId> | null> = arm.constants;
    if (effect) {
        return (
            matches === null &&
            rowCount(arm.keys) === 2 &&
            kept.references.constants.at(0).position === fallback.position
        );
    }
    return (
        matches !== null &&
        rowCount(matches) === 1 &&
        rowAt(matches, 0).position === key.position &&
        rowCount(arm.keys) === 1 &&
        kept.references.constants.count() === 1 &&
        kept.references.constants.at(0).position === key.position
    );
}

export function labelSelection(guard: boolean, effect: boolean, answer: boolean): boolean {
    let stamps = new BodyStamps();
    let constants = new Arena<Constant>();
    const type = new Id<TypeRow>(0);
    constants.add(new ScalarConstant(type, Scalar.logical(false)));
    const fallback = constants.add(new ScalarConstant(type, Scalar.logical(false)));
    const flag = constants.add(new ScalarConstant(type, Scalar.logical(answer)));
    let bodies = createList<Code>();
    appendRow(bodies, labels(stamps, flag, guard, effect, null));
    const template = new Part(move(bodies), new IdList<ClosureKey>(), new References());
    let reports = budget();
    let question = new LiteralOnly();
    const selection = select(question, template, template.closures, constants, reports, null);
    if (selection === null || !selection.changed) {
        return false;
    }
    const range = new Run<Constant, DirectRows>(1, 2);
    const kept = selection.part(template, template.closures, constants, range, stamps);
    const tree = kept.body(0).structure();
    const op: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, 1).kind;
    const decided = effect || (guard && !answer);
    const links: uint32 = effect ? 3 : decided ? 2 : 1;
    if (!is<Switch<Child>>(op) || rowCount(op.arms) !== 1 || rowCount(tree.links) !== links) {
        return false;
    }
    const arm = rowAt(op.arms, 0);
    const miss = op.miss;
    if (miss === null || (arm.body.position === miss.position) !== (!guard && answer)) {
        return false;
    }
    const target: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, arm.body.position).kind;
    if (
        !is<Sequence>(target) ||
        rowCount(target.children) !== 0 ||
        !is<StatementRef>(target.enter.node) ||
        target.enter.node.owner.serial !== tree.owner.serial
    ) {
        return false;
    }
    const count: uint32 = !guard && effect ? 2 : 1;
    if (rowCount(arm.keys) !== count || rowAt(arm.keys, 0).decision === null) {
        return false;
    }
    const check: Child | null = guard ? arm.guard : rowCount(arm.keys) === 2 ? rowAt(arm.keys, 1) : null;
    if (!decided) {
        return check === null && kept.references.constants.count() === 0;
    }
    if (check === null || check.decision === null) {
        return false;
    }
    const row = rowAt(tree.expressions, check.expression.position);
    if (!is<TestPoint>(rowAt(row.site.phases, check.decision.phase))) {
        return false;
    }
    const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = row.kind;
    if (!is<Literal>(kind) || kind.constant.position !== flag.position) {
        return false;
    }
    const choice = new Id<OperationRow>(effect ? 1 : 0);
    const point = tree.link(choice).point;
    const operation = kept.body(0).rows.operations.at(choice).operation;
    if (!is<Choose>(operation) || !is<ExpressionRef>(point.node)) {
        return false;
    }
    const operand = operation.test;
    const expected = answer ? flag : fallback;
    return (
        is<Id<Constant>>(operand) &&
        operand.position === expected.position &&
        kept.references.constants.at(0).position === expected.position &&
        point.node.position === check.expression.position &&
        point.phase === check.decision.phase
    );
}

function guardedStore(stamps: mut<BodyStamps>, presence: boolean, when: boolean): Code {
    let builder = new Builder(stamps.next());
    const type = new Id<TypeRow>(0);
    const input = builder.input(type, ownedPassing, new SlotName("target", at()));
    const place = builder.place(input);
    const binding = builder.binding(input);
    const scope = builder.scopeRef(builder.root);
    const root = builder.statement(at());
    const start = builder.point(new Enter());
    let operations = new IdList<OperationRow>();
    const bound = builder.statement(at());
    const limit = builder.expression(at(), type);
    const observation = builder.point(new Observe());
    const count = new Id<Constant>(0);
    builder.endExpression(limit, new Literal(count, null));
    const check = builder.point(new Check());
    builder.append(operations, at(), new Bound(new Id<Constant>(1), count, below, true, false), check);
    builder.endStatement(
        bound,
        new PatternCheck<Child>(new Child(limit, ownedPassing, observation, null, null), 2, check, null),
    );
    const store = builder.statement(at());
    builder.destination(place);
    const target = builder.expression(at(), type);
    const selection = builder.point(new SelectPlace());
    builder.endExpression(target, new Read(binding, null));
    const old = builder.point(new Observe());
    const decision = builder.point(new TestPoint());
    const condition = new StoreCondition(old, presence, decision, when);
    const right = builder.expression(at(), type);
    const take = builder.point(new Observe());
    const value = new Id<Constant>(2);
    builder.endExpression(right, new Literal(value, null));
    const replace = builder.point(new Activate());
    const install = builder.point(new Install());
    let nested = new IdList<OperationRow>();
    builder.append(nested, at(), new Write(place, value, null), install);
    const written = builder.rows.block(nested);
    const empty = new Block(0, 0);
    builder.append(operations, at(), new Choose(place, when ? written : empty, when ? empty : written), decision);
    const selected = new Child(target, ownedPassing, selection, null, null);
    const replacement = new Child(right, ownedPassing, take, null, null);
    builder.endStatement(
        store,
        new Store<Child>(selected, replacement, new StorePoints(replace, install), condition, null),
    );
    let children = createList<StatementRef>();
    appendRow(children, bound);
    appendRow(children, store);
    const end = builder.point(new Complete());
    builder.endStatement(root, new Sequence(scope, move(children), start, end));
    const block = builder.rows.block(operations);
    return new Code(move(builder).finish(block, null), new Ways(), createList<TemplateBranch>(), null);
}

function recorded(code: Code, when: boolean, answer: boolean | null): Kept {
    if (answer === null) {
        return allOf(code.body);
    }
    let kept = new Kept(code.body.rows.operations.count());
    kept.keep(new Id<OperationRow>(0), 0);
    kept.choose(new Id<OperationRow>(2), 0, answer);
    if (answer === when) {
        kept.keep(new Id<OperationRow>(1), 0);
    }
    return move(kept);
}

export function conditionalStore(presence: boolean, when: boolean, answer: boolean | null): boolean {
    let stamps = new BodyStamps();
    const code = guardedStore(stamps, presence, when);
    const kept = recorded(code, when, answer);
    const uses = new Uses(code.body, kept);
    const body = tidy(code.body, kept, uses, stamps, null);
    const tree = body.structure();
    const bound: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, 1).kind;
    if (
        !is<PatternCheck<Child>>(bound) ||
        bound.index !== 2 ||
        bound.limit.expression.position !== 0 ||
        !is<Check>(rowAt(rowAt(tree.statements, 1).site.phases, bound.check.phase))
    ) {
        return false;
    }
    const store: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, 2).kind;
    if (answer !== null && answer !== when) {
        return (
            is<Evaluate<Child>>(store) &&
            store.value.expression.position === 1 &&
            rowCount(tree.expressions) === 2 &&
            rowCount(tree.links) === 1
        );
    }
    if (!is<Store<Child>>(store) || store.place.expression.position !== 1 || store.value.expression.position !== 2) {
        return false;
    }
    const test = store.condition;
    if (answer !== null) {
        return test === null && rowCount(tree.links) === 2;
    }
    const statement = rowAt(tree.statements, 2);
    return (
        test !== null &&
        test.when === when &&
        test.presence === presence &&
        is<Observe>(rowAt(statement.site.phases, test.old.phase)) &&
        is<TestPoint>(rowAt(statement.site.phases, test.decision.phase)) &&
        test.old.phase < test.decision.phase &&
        test.decision.phase < store.replace.phase &&
        store.replace.phase < store.install.phase &&
        rowCount(tree.links) === 3
    );
}
