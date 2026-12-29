import { Arena } from "../../src/base/identity/arena.js";
import { Id } from "../../src/base/identity/id.js";
import { IdList } from "../../src/base/identity/list.js";
import type { BodyRows } from "../../src/core/bodies/body.js";
import { Builder } from "../../src/core/bodies/builder.js";
import { FunctionValue, Literal } from "../../src/core/bodies/expressions.js";
import { Child, type Pause } from "../../src/core/bodies/links.js";
import {
    Branch,
    Evaluate,
    Handler,
    Protected,
    Sequence,
    type StatementKind,
} from "../../src/core/bodies/statements.js";
import { BodyStamps, Complete, Enter, Observe, type Point, StatementRef } from "../../src/core/bodies/structure.js";
import { Ways } from "../../src/core/bodies/ways.js";
import type { Test } from "../../src/core/operations/compute.js";
import { Choose, Handler as Catch, Finalizer, Protect } from "../../src/core/operations/control.js";
import type { OperationRow } from "../../src/core/operations/operation.js";
import { Block } from "../../src/core/storage/block.js";
import { type Constant, type ConstantId, ScalarConstant } from "../../src/core/storage/constant.js";
import type { ClosureKey } from "../../src/core/storage/key.js";
import { Origin, roleWritten } from "../../src/core/storage/origin.js";
import { type DirectRows, Run } from "../../src/core/storage/run.js";
import { Counter } from "../../src/diagnostics/counter.js";
import { budgetWork } from "../../src/diagnostics/dimensions.js";
import { Reports } from "../../src/diagnostics/reports.js";
import { active } from "../../src/instances/active.js";
import { tidy } from "../../src/instances/tidy.js";
import { Uses } from "../../src/instances/uses.js";
import { Code, Part, References, select } from "../../src/instances/part.js";
import { type Division, type Question } from "../../src/instances/question.js";
import { type borrow, is, move, type mut, type uint32 } from "../../src/platform/core.js";
import { appendRow, createList, rowAt, rowCount } from "../../src/platform/list.js";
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
        _row: Test,
        _left: TypeId | null,
        _reports: mut<Reports>,
    ): Division | null {
        return null;
    }
    term(this: mut<LiteralOnly>, _term: TypeId, _reports: mut<Reports>): Scalar | null {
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
    builder.endExpression(value, new FunctionValue<Child>(new Id<ClosureKey>(index), createList<Child>()));
    builder.endStatement(statement, new Evaluate<Child>(new Child(value, ownedPassing, take, null)));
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
    builder.endExpression(value, new Literal(flag));
    const yes = arm(builder, 1);
    const no = arm(builder, 2);
    const none = new Block(0, 0);
    let operations = new IdList<OperationRow>();
    builder.append(operations, at(), new Choose(flag, none, none), decision);
    builder.endStatement(branch, new Branch<Child>(new Child(value, ownedPassing, take, decision), yes, no));
    let children = createList<StatementRef>();
    appendRow(children, branch);
    const end = builder.point(new Complete());
    builder.endStatement(root, new Sequence(scope, move(children), start, end));
    let ways = new Ways();
    ways.add(false, true, 0);
    const block = builder.rows.block(operations);
    return new Code(move(builder).finish(block, null), move(ways));
}

function arrow(stamps: mut<BodyStamps>, id: ConstantId): Code {
    let builder = new Builder(stamps.next());
    const scope = builder.scopeRef(builder.root);
    const root = builder.statement(at());
    const start = builder.point(new Enter());
    const statement = builder.statement(at());
    const value = builder.expression(at(), new Id<TypeRow>(0));
    const take = builder.point(new Observe());
    builder.endExpression(value, new Literal(id));
    builder.endStatement(statement, new Evaluate<Child>(new Child(value, ownedPassing, take, null)));
    let children = createList<StatementRef>();
    appendRow(children, statement);
    const end = builder.point(new Complete());
    builder.endStatement(root, new Sequence(scope, move(children), start, end));
    return new Code(move(builder).finish(new Block(0, 0), null), new Ways());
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
    const selection = select(question, template, template.closures, constants, reports);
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
    builder.endStatement(guard, new Protected(body, new Handler(error, handler), finalizer, after));
    let children = createList<StatementRef>();
    appendRow(children, guard);
    const end = builder.point(new Complete());
    builder.endStatement(root, new Sequence(scope, move(children), start, end));
    const block = builder.rows.block(ids);
    let ways = new Ways();
    ways.add(false, true, 0);
    return new Code(move(builder).finish(block, null), move(ways));
}

export function quiet(cleanup: boolean): boolean {
    let stamps = new BodyStamps();
    const code = protectedCode(stamps, cleanup);
    let question = new LiteralOnly();
    const constants = new Arena<Constant>();
    let reports = budget();
    const kept = active(question, code.body, code.ways, constants, reports);
    if (kept === null) {
        return false;
    }
    const uses = new Uses(code.body, kept);
    const body = tidy(code.body, kept, uses, stamps);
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
