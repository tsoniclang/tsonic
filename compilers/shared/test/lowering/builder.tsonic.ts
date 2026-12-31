import { Id } from "../../src/base/identity/id.js";
import { IdList } from "../../src/base/identity/list.js";
import { BodyRows } from "../../src/core/bodies/body.js";
import { Builder } from "../../src/core/bodies/builder.js";
import { Negate, Read } from "../../src/core/bodies/expressions.js";
import { Child, Link } from "../../src/core/bodies/links.js";
import { Branch, Sequence } from "../../src/core/bodies/statements.js";
import {
    BodyStamps,
    Complete,
    Enter,
    ExpressionRef,
    Observe,
    Point,
    StatementRef,
} from "../../src/core/bodies/structure.js";
import { Choose, Leave, ReturnExit } from "../../src/core/operations/control.js";
import { OperationRow } from "../../src/core/operations/operation.js";
import { Block } from "../../src/core/storage/block.js";
import { Origin, roleWritten } from "../../src/core/storage/origin.js";
import { SlotName } from "../../src/core/storage/slot.js";
import { is, move, type uint32 } from "../../src/platform/core.js";
import { appendRow, createList, rowAt, rowCount } from "../../src/platform/list.js";
import type { Node } from "../../src/syntax/nodes/node.js";
import { ownedPassing, type TypeRow } from "../../src/types/rows/type-rows.js";

function source(): Origin {
    return new Origin(new Id<Node>(1), roleWritten);
}

export function ordered(): boolean {
    let stamps = new BodyStamps();
    const discarded = stamps.next();
    const owner = stamps.next();
    let builder = new Builder(owner);
    const at = source();
    const type = new Id<TypeRow>(1);
    const input = builder.input(type, ownedPassing, new SlotName("x", at));
    const binding = builder.binding(input);
    const scope = builder.scopeRef(builder.root);
    const root = builder.statement(at);
    const enter = builder.point(new Enter());
    const branch = builder.statement(at);
    const outer = builder.expression(at, type);
    const inner = builder.expression(at, type);
    builder.point(new Observe());
    builder.endExpression(inner, new Read(binding, null));
    const take = builder.point(new Complete());
    const decision = builder.decision();
    builder.endExpression(outer, new Negate<Child>(new Child(inner, ownedPassing, take, null, null)));
    const yes = builder.statement(at);
    const start = builder.point(new Enter());
    const end = builder.point(new Complete());
    builder.endStatement(yes, new Sequence(scope, createList<StatementRef>(), start, end));
    const empty = new Block(0, 0);
    let ids = new IdList<OperationRow>();
    const choose = new Choose(builder.place(input), empty, empty);
    const id = builder.append(ids, at, choose, decision);
    builder.endStatement(
        branch,
        new Branch<Child>(new Child(outer, ownedPassing, decision, decision, null), yes, null),
    );
    let children = createList<StatementRef>();
    appendRow(children, branch);
    const done = builder.point(new Complete());
    builder.endStatement(root, new Sequence(scope, move(children), enter, done));
    const block = builder.rows.block(ids);
    const body = move(builder).finish(block, null);
    const tree = body.structure();
    const link = tree.link(id);
    const controlled = link.point.node;
    const name = rowAt(tree.bindings, binding.position).name;
    if (name === null || !is<ExpressionRef>(controlled)) {
        return false;
    }
    return (
        owner.serial !== discarded.serial &&
        tree.owner.serial === owner.serial &&
        tree.root.position === 0 &&
        rowCount(tree.statements) === 3 &&
        rowCount(tree.expressions) === 2 &&
        is<Sequence>(rowAt(tree.statements, 0).kind) &&
        is<Branch<Child>>(rowAt(tree.statements, 1).kind) &&
        is<Sequence>(rowAt(tree.statements, 2).kind) &&
        is<Negate<Child>>(rowAt(tree.expressions, outer.position).kind) &&
        decision.phase === 2 &&
        is<Observe>(rowAt(rowAt(tree.expressions, outer.position).site.phases, 1)) &&
        rowCount(rowAt(tree.expressions, inner.position).site.phases) === 1 &&
        is<Read>(rowAt(tree.expressions, inner.position).kind) &&
        name === "x" &&
        controlled.position === outer.position &&
        link.position === 0 &&
        link.point.phase === decision.phase
    );
}

export function ordinals(fault: uint32): boolean {
    let stamps = new BodyStamps();
    const owner = stamps.next();
    let rows = new BodyRows(owner);
    const statement = new Point(new StatementRef(owner, 0), 0);
    const expression = new Point(new ExpressionRef(owner, 0), 0);
    const row = new OperationRow(source(), new Leave(new ReturnExit(null)));
    rows.record(row, new Link(statement, 0));
    rows.record(row, new Link(expression, 0));
    const other = new Point(new StatementRef(stamps.next(), 0), 0);
    const position: uint32 = fault === 1 ? 0 : fault === 2 ? 2 : 1;
    rows.record(row, new Link(fault === 3 ? other : statement, position));
    return rows.nextOrdinal(statement) === 2 && rows.nextOrdinal(expression) === 1;
}
