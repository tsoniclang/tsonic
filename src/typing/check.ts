import { IdList } from "../base/id-list.js";
import { issueBODY01, issueBODY02 } from "../diagnostics/codes.js";
import { chargeStatement } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { is, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { Span } from "../source/span.js";
import { Constructor, Routine } from "../syntax/declaration.js";
import { LoopExit } from "../syntax/leaves.js";
import type { NodeId } from "../syntax/node.js";
import { evaluateForUpdate, evaluateStatement } from "../syntax/operation-roles.js";
import { Assignment, Block, Branch as If, Evaluation as Evaluate, ForLoop, Local as Binding,
    Return as Returning, Uninitialized, WhileLoop } from "../syntax/statement.js";
import { kindNever, kindVoid } from "../types/domains.js";
import { typeName } from "../types/type-names.js";
import { assign, declare } from "./assignment.js";
import { type BodyResult, TypedBody, TypedRows } from "./body.js";
import { Grant } from "./transfers.js";
import { bindInputs } from "./construction.js";
import { condition } from "./conditions.js";
import { type Context, unwritten } from "./context.js";
import { type ExpressionId, Faulty, type TypedExpression } from "./expressions.js";
import { Destination } from "./findings.js";
import { installations } from "./installation.js";
import { Reach } from "./loops.js";
import { Request } from "./operands.js";
import { checkExpression } from "./spine.js";
import { type Action, Branch, Declaration, Evaluation, Loop, Return, type StatementId, Store,
    type TypedStatement, Update } from "./statements.js";

class Checker {
    rows: TypedRows;
    private readonly annotation: NodeId;
    private readonly output: BodyResult;

    constructor(annotation: NodeId, rows: owned<TypedRows>, output: BodyResult) {
        this.rows = move(rows);
        this.output = output;
        this.annotation = annotation;
    }

    private completed(context: Context, id: ExpressionId): boolean {
        const value = this.rows.expressions.at(id);
        return is<Faulty>(value.meaning) || !context.headers.types().kind(value.type).same(kindNever);
    }

    private test(this: mut<Checker>, context: mut<Context>, node: NodeId, path: mut<Reach>,
        reports: mut<Reports>): ExpressionId | null {
        const id = checkExpression(context, this.rows, new Request(node, null, false), reports);
        if (id === null) return null;
        condition(context, this.rows.expressions.at(id), reports);
        if (!this.completed(context, id)) path.active = false;
        return id;
    }

    private branch(this: mut<Checker>, context: mut<Context>, node: NodeId, data: If, path: mut<Reach>,
        reports: mut<Reports>): Branch | null {
        const test = this.test(context, data.test.of(node), path, reports);
        if (test === null) return null;
        const known = this.rows.known.test(this.rows.expressions, test);
        const otherwise = path.active && (known === null || !known);
        if (known !== null && !known) path.active = false;
        const yes = this.statement(context, data.consequent.of(node), path, reports);
        const thenContinues = path.active;
        path.active = otherwise;
        const other = data.alternative;
        const no = other === null ? null : this.statement(context, other.of(node), path, reports);
        path.active = thenContinues || path.active;
        if (yes === null || (other !== null && no === null)) return null;
        return new Branch(test, yes, no);
    }

    private loop(this: mut<Checker>, context: mut<Context>, node: NodeId, data: ForLoop, path: mut<Reach>,
        reports: mut<Reports>): Loop | null {
        const initial = data.initializer;
        const initializer = initial === null ? null : this.statement(context, initial.of(node), path, reports);
        if (reports.stopped()) return null;
        const guard = data.test;
        const test = guard === null ? null : this.test(context, guard.of(node), path, reports);
        if (guard !== null && test === null) return null;
        const known = test === null ? true : this.rows.known.test(this.rows.expressions, test);
        let inner = new Reach(path.active && (known === null || known), true);
        const body = this.statement(context, data.body.of(node), inner, reports);
        inner.step();
        const update = data.update;
        const step = update === null ? null : this.statement(context, update.of(node), inner, reports);
        path.active = inner.exits(path.active && (known === null || !known));
        if (body === null || (initial !== null && initializer === null) || (update !== null && step === null)) return null;
        return new Loop(initializer, test, body, step);
    }

    private returned(this: mut<Checker>, context: mut<Context>, node: NodeId, data: Returning,
        reports: mut<Reports>): Return | null {
        const child = data.value;
        if (child === null) {
            const kind = context.headers.types().kind(context.result);
            if (!kind.same(kindVoid)) {
                const syntax = context.bindings.syntax();
                reports.report(Finding.difference(issueBODY02, syntax.span(node), syntax.span(this.annotation),
                    typeName(kind), "Void"));
            }
            return new Return(null);
        }
        const request = new Request(child.of(node), context.result, false);
        const id = checkExpression(context, this.rows, request, reports);
        if (id === null) return null;
        const value: TypedExpression = this.rows.expressions.at(id);
        if (new Grant(this.output.access, context.result, null).accepts(context, this.rows, value, reports)) {
            Destination.value(context.result, this.annotation).fits(context, request.node, value.type, reports);
        }
        return new Return(id);
    }

    private evaluate(this: mut<Checker>, context: mut<Context>, node: NodeId, data: Evaluate,
        reports: mut<Reports>): Evaluation | Store | Update | null {
        if (!data.role.same(evaluateStatement) && !data.role.same(evaluateForUpdate)) return unwritten(node);
        const source = data.expression.of(node);
        const value = context.bindings.syntax().production(source);
        if (is<Assignment>(value)) return assign(context, this.rows, source, value, reports);
        const id = checkExpression(context, this.rows, new Request(source, null, false), reports);
        return id === null ? null : new Evaluation(id);
    }

    private action(this: mut<Checker>, context: mut<Context>, node: NodeId, path: mut<Reach>,
        reports: mut<Reports>): Action | null {
        const syntax = context.bindings.syntax();
        const data = syntax.production(node);
        if (is<Block>(data)) {
            let children = new IdList<TypedStatement>();
            const range = data.statements;
            for (let i: uint32 = 0; i < range.count; i += 1) {
                const child = context.bindings.syntax().child(node, range.first + i);
                const id = this.statement(context, child, path, reports);
                if (reports.stopped()) return null;
                if (id !== null) children.append(id);
            }
            return this.rows.sequence(children);
        }
        if (is<If>(data)) return this.branch(context, node, data, path, reports);
        if (is<WhileLoop>(data)) {
            const phases = new ForLoop(null, data.test, null, data.body);
            return this.loop(context, node, phases, path, reports);
        }
        if (is<ForLoop>(data)) return this.loop(context, node, data, path, reports);
        if (is<LoopExit>(data)) return path.jump(data, syntax.span(node), reports);
        if (is<Returning>(data)) {
            path.active = false;
            return this.returned(context, node, data, reports);
        }
        if (is<Binding | Uninitialized>(data)) {
            const binding = declare(context, this.rows, node, data, reports);
            if (binding === null) this.rows.locals.refuse(node);
            return binding;
        }
        if (is<Evaluate>(data)) return this.evaluate(context, node, data, reports);
        return unwritten(node);
    }

    statement(this: mut<Checker>, context: mut<Context>, node: NodeId, path: mut<Reach>,
        reports: mut<Reports>): StatementId | null {
        if (reports.stopped() || !reports.admitWork(chargeStatement, 1, context.bindings.syntax().span(node))) return null;
        const action = this.action(context, node, path, reports);
        if (action === null) return null;
        const value = is<Declaration>(action) ? action.initializer : is<Evaluation>(action) ? action.expression
            : is<Store>(action) ? action.value : is<Update>(action) ? action.value : null;
        if (value !== null && !this.completed(context, value)) path.active = false;
        return this.rows.statement(node, action);
    }
}

export function checkBody(context: mut<Context>, reports: mut<Reports>): TypedBody | null {
    const syntax = context.bindings.syntax();
    const definition = context.bindings.definition(context.declaration);
    const data = syntax.production(definition);
    if (!is<Routine>(data) && !is<Constructor>(data)) return unwritten(definition);
    const body = is<Constructor>(data) ? data.body.of(definition)
        : data.body === null ? null : data.body.of(definition);
    if (body === null) return unwritten(definition);
    const annotation = is<Routine>(data) ? data.result.of(definition) : data.name.of(definition);
    let inputs = new TypedRows();
    const output = bindInputs(context, data, inputs);
    let checker = new Checker(annotation, move(inputs), output);
    const before = reports.findingCount();
    let path = new Reach(true, false);
    const root = checker.statement(context, body, path, reports);
    if (root === null || reports.stopped()) return null;
    const kind = context.headers.types().kind(context.result);
    if (path.active && !kind.same(kindVoid)) {
        const written = context.bindings.syntax();
        const span = written.span(body);
        const closing = new Span(span.key(), span.end() - 1, span.end());
        reports.report(Finding.difference(issueBODY01, closing, written.span(annotation), typeName(kind), "Fallthrough"));
    }
    if (reports.stopped() || reports.findingCount() !== before) return null;
    if (output.constructing) installations(context, checker.rows, root, reports);
    if (reports.stopped() || reports.findingCount() !== before) return null;
    const empty = new TypedRows();
    const rows = move(checker.rows);
    checker.rows = move(empty);
    return new TypedBody(move(rows), root, output, path.active);
}
