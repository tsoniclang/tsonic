import { IdList } from "../../base/identity/list.js";
import {
    issueBODY01,
    issueBODY02,
    issueFIELD07,
    issueFINALLY01,
    issueFINALLY02,
    issueSWITCH03,
} from "../../diagnostics/codes.js";
import { chargeStatement } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { routeBreak, routeClosed, routeError, routeReturn } from "../../flow/routes.js";
import { Error, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { Span } from "../../source/span.js";
import { compilerPlaces } from "./compiling.js";
import { hasParts } from "../../names/declarations/destructuring.js";
import { parameters } from "../../names/bindings/inputs.js";
import { bodyOf } from "../../names/bindings/locals.js";
import type { Siblings } from "../../syntax/nodes/children.js";
import { ComputedFunction, Constructor, Routine } from "../../syntax/nodes/declaration.js";
import { settles } from "../../syntax/tokens/assignment.js";
import { Arrow } from "../../syntax/nodes/expression.js";
import { LoopExit } from "../../syntax/tokens/leaves.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import {
    evaluateForUpdate,
    evaluateRelay,
    evaluateStatement,
    evaluateThrow,
    evaluateYield,
} from "../../syntax/tokens/operation-roles.js";
import {
    Assignment,
    Block,
    Branch as If,
    Clause,
    DoLoop,
    Evaluation as Evaluate,
    ForEach,
    ForLoop,
    Local as Binding,
    Protected,
    Return as Returning,
    Switch,
    Uninitialized,
    WhileLoop,
} from "../../syntax/nodes/statement.js";
import { kindVoid } from "../../types/domains/domains.js";
import { ownedPassing, PassingMode } from "../../types/rows/type-rows.js";
import { appendRow } from "../../platform/list.js";
import { WriteSite, declare } from "../statements/assignment.js";
import { Round } from "../context/attempt.js";
import { BodyEnd, BodyResult, TypedBody, TypedRows } from "../rows/body.js";
import { term } from "../places/findings.js";
import { declareQuote, expressionBody, Result } from "./fragment.js";
import { bindInputs } from "../inputs/construction.js";
import { condition } from "../choices/conditions.js";
import type { Bodies, Context, Output } from "../context/context.js";
import { avoidable } from "../branches/endings.js";
import { Guard } from "./handlers.js";
import { closeScope, fail, go, jump, leave, step } from "../branches/exits.js";
import { type ExpressionId } from "../rows/expressions.js";
import type { LocalId } from "../rows/locals.js";
import { thrown } from "../statements/failure.js";
import { installations } from "../places/installation.js";
import { relayed, Visited } from "../statements/iteration.js";
import { distribute } from "../statements/pattern-assignments.js";
import { parted, Whole } from "../patterns/bindings.js";
import { ReturnSource } from "../../signatures/types/results.js";
import { conclude, type Returned, type Unresolved, Way } from "../rows/returned.js";
import { exits } from "../context/narrowing.js";
import { Request } from "../choices/operands.js";
import { settle } from "./settling.js";
import { acknowledgedWrite, checkExpression } from "../expressions/spine.js";
import { Cases } from "../statements/switches.js";
import { ended, release } from "../branches/releases.js";
import { refuseLocal } from "../inputs/static.js";
import { elementType, ownInputs, refuse, suspension, YieldSite } from "../resources/suspension.js";
import {
    type Action,
    asks,
    type Combine,
    Branch,
    type SwitchChoice,
    Evaluation,
    Handler,
    Iteration,
    Loop,
    LoopBody,
    Protect,
    type Relaying,
    Return,
    Sequence,
    type Settling,
    type StatementId,
    type Store,
    type Throw,
    type TypedStatement,
    type Extend,
    type Update,
    type Yielding,
} from "../rows/statements.js";

class Checker {
    rows: TypedRows;
    readonly annotation: NodeId;
    readonly output: Output;
    // The findings before the body.
    readonly before: uint32;
    // Directly in a case of a `switch`, without a loop in between.
    private inCase: boolean;
    // A jump may only target loops opened inside the innermost running finalizer.
    private finalizerDepth: uint32 | null;
    constructor(annotation: NodeId, rows: owned<TypedRows>, output: Output, before: uint32) {
        this.rows = move(rows);
        this.output = output;
        this.annotation = annotation;
        this.before = before;
        this.finalizerDepth = null;
        this.inCase = false;
    }

    private test(this: mut<Checker>, context: mut<Context>, node: NodeId, reports: mut<Reports>): ExpressionId | null {
        const first = this.rows.expressions.count();
        const id = checkExpression(context, this.rows, new Request(node, null, false), reports);
        if (id === null) {
            return null;
        }
        ended(context, this.rows, id, first, reports);
        condition(context, this.rows.expressions.at(id), reports);
        return id;
    }

    private branch(
        this: mut<Checker>,
        context: mut<Context>,
        node: NodeId,
        data: If,
        reports: mut<Reports>,
    ): Branch | null {
        const test = this.test(context, data.test.of(node), reports);
        if (test === null) {
            return null;
        }
        const site = context.bindings.syntax().span(node);
        const fork = context.flow.split(this.rows, test, context.headers.editTypes(), site, reports);
        let end = exits(fork.yes.mark);
        const active = context.exits.active;
        context.exits.active = fork.enter(context.flow.facts, true) && active;
        const yes = this.statement(context, data.consequent.of(node), reports);
        if (context.exits.active) {
            context.flow.collect(end, context.headers.editTypes(), site, reports);
        }
        context.exits.active = fork.enter(context.flow.facts, false) && active;
        const other = data.alternative;
        const no = other === null ? null : this.statement(context, other.of(node), reports);
        if (context.exits.active) {
            context.flow.collect(end, context.headers.editTypes(), site, reports);
        }
        context.exits.active = end.resume(context.flow.facts);
        if (yes === null || (other !== null && no === null)) {
            return null;
        }
        return new Branch(test, yes, no);
    }

    private choose(
        this: mut<Checker>,
        context: mut<Context>,
        node: NodeId,
        data: Switch,
        reports: mut<Reports>,
    ): SwitchChoice | Sequence | null {
        const opened = Cases.open(context, this.rows, node, data, reports);
        if (opened === null) {
            return null;
        }
        let cases = move(opened);
        const outer = this.inCase;
        for (let position: uint32 = 0; position < data.clauses.count && !reports.stopped(); position += 1) {
            const clause = context.bindings.syntax().child(node, data.clauses.first + position);
            const form = context.bindings.syntax().production(clause);
            if (!is<Clause>(form)) {
                throw new Error("Expected the cases of a body");
            }
            const keys = cases.enter(context, this.rows, clause, form, reports);
            this.inCase = true;
            const body = this.statement(context, form.body.of(clause), reports);
            this.inCase = outer;
            cases.leave(context, clause, move(keys), body, reports);
        }
        return move(cases).close(context, this.rows, reports);
    }

    private loop(
        this: mut<Checker>,
        context: mut<Context>,
        node: NodeId,
        data: ForLoop,
        reports: mut<Reports>,
    ): Loop | Iteration | null {
        const initial = data.initializer;
        const initializer = initial === null ? null : this.statement(context, initial.of(node), reports);
        if (reports.stopped() || (initial !== null && initializer === null)) {
            return null;
        }
        return this.repeated(context, node, data, initializer, reports);
    }

    private visit(
        this: mut<Checker>,
        context: mut<Context>,
        node: NodeId,
        data: ForEach,
        reports: mut<Reports>,
    ): Loop | Iteration | null {
        const visited = Visited.check(context, this.rows, node, data, reports);
        if (visited === null) {
            return null;
        }
        if (visited.holds) {
            context.exits.hold();
        }
        return this.repeated(context, node, new ForLoop(null, null, null, data.body, data.label), visited, reports);
    }

    // `before` is what comes before the rounds.
    private repeated(
        this: mut<Checker>,
        context: mut<Context>,
        node: NodeId,
        data: ForLoop,
        before: StatementId | Visited | null,
        reports: mut<Reports>,
    ): Loop | Iteration | null {
        const outermost = context.choices.enter(node);
        const outer = this.inCase;
        this.inCase = false;
        const entered = context.exits.active;
        const start = new Round(context, this.rows);
        while (true) {
            const findings = reports.beginFlow();
            const result = this.rounds(context, node, data, before, reports);
            if (reports.stopped()) {
                return null;
            }
            const clean = context.choices.bounded() || reports.findingCount() === findings;
            if (!outermost || !clean || !context.choices.advance(context.bindings.syntax(), this.rows, node, reports)) {
                if (outermost) {
                    context.choices.reset();
                }
                context.choices.leave();
                this.inCase = outer;
                return reports.commitFlow(findings) ? result : null;
            }
            reports.discardFlow(findings);
            start.rewind(context, this.rows);
            context.exits.active = entered;
            if (context.choices.bounded()) {
                context.exits.isolate();
            } else {
                context.exits.connect();
            }
        }
    }

    // The test of a loop. The answer no leaves it.
    private ends(
        this: mut<Checker>,
        context: mut<Context>,
        node: NodeId,
        guard: NodeId,
        reports: mut<Reports>,
    ): ExpressionId | null {
        const site = context.bindings.syntax().span(node);
        const test = this.test(context, guard, reports);
        if (test === null) {
            return null;
        }
        const choice = context.flow.split(this.rows, test, context.headers.editTypes(), site, reports);
        if (choice.enter(context.flow.facts, false) && context.exits.active) {
            go(context, routeBreak, site, reports);
        }
        context.exits.active = choice.enter(context.flow.facts, true) && context.exits.active;
        return test;
    }

    private rounds(
        this: mut<Checker>,
        context: mut<Context>,
        node: NodeId,
        data: ForLoop,
        before: StatementId | Visited | null,
        reports: mut<Reports>,
    ): Loop | Iteration | null {
        const site = context.bindings.syntax().span(node);
        const mark = context.flow.facts.mark();
        let header = exits(mark);
        context.flow.collect(header, context.headers.editTypes(), site, reports);
        const start = new Round(context, this.rows);
        while (!reports.stopped()) {
            header.resume(context.flow.facts);
            const findings = reports.beginFlow();
            context.choices.restart();
            context.exits.openLoop(mark);
            const guard = data.test;
            const late = is<DoLoop>(context.bindings.syntax().production(node));
            const first = guard === null || late ? null : this.ends(context, node, guard.of(node), reports);
            const item = is<Visited>(before) ? this.next(context, before, site, reports) : null;
            const pattern = is<Visited>(before) ? before.pattern(context) : null;
            const whole =
                item === null || !is<Visited>(before)
                    ? null
                    : new Whole(item, this.rows.expressions.at(before.source).node);
            const body =
                pattern === null || whole === null
                    ? this.statement(context, data.body.of(node), reports)
                    : this.inside(context, pattern, whole, data.body.of(node), reports);
            step(context, site, reports);
            const test = guard === null || !late ? first : this.ends(context, node, guard.of(node), reports);
            const update = data.update;
            const last = update === null ? null : this.statement(context, update.of(node), reports);
            if (context.exits.active && context.flow.collect(header, context.headers.editTypes(), site, reports)) {
                reports.discardFlow(findings);
                context.exits.closeLoop(context.flow.facts, true);
                start.rewind(context, this.rows);
                context.flow.forgetAnswer();
                continue;
            }
            if (!reports.commitFlow(findings)) {
                return null;
            }
            context.exits.closeLoop(context.flow.facts, false);
            if (body === null || (guard !== null && test === null) || (update !== null && last === null)) {
                return null;
            }
            const round = new LoopBody(body, data.label);
            if (!is<Visited>(before)) {
                return new Loop(before, test, round, last, late);
            }
            return item === null ? null : new Iteration(before.source, item, before.bound, round, before.holds);
        }
        return null;
    }

    // The names of the pattern live around the body.
    private inside(
        this: mut<Checker>,
        context: mut<Context>,
        pattern: NodeId,
        whole: Whole,
        body: NodeId,
        reports: mut<Reports>,
    ): StatementId | null {
        context.exits.openScope();
        const names = this.divided(context, pattern, whole, reports);
        const rest = this.statement(context, body, reports);
        const site = context.bindings.syntax().span(body);
        closeScope(context, site, reports);
        if (names === null || rest === null) {
            return null;
        }
        let children = new IdList<TypedStatement>();
        children.append(names);
        children.append(rest);
        const group = this.rows.sequence(children);
        return this.rows.statement(body, group);
    }

    private divided(
        this: mut<Checker>,
        context: mut<Context>,
        pattern: NodeId,
        whole: Whole,
        reports: mut<Reports>,
    ): StatementId | null {
        if (reports.stopped() || !reports.admitWork(chargeStatement, 1, context.bindings.syntax().span(pattern))) {
            return null;
        }
        const first = this.rows.expressions.count();
        const group = parted(context, this.rows, pattern, whole, reports);
        if (group === null) {
            return null;
        }
        const id = this.rows.statement(pattern, group);
        release(context, this.rows, id, first, reports);
        return id;
    }

    private start(
        this: mut<Checker>,
        context: mut<Context>,
        owner: NodeId,
        body: NodeId,
        reports: mut<Reports>,
    ): StatementId | null {
        if (is<Block>(context.bindings.syntax().production(body))) {
            return this.statement(context, body, reports);
        }
        return this.expression(context, owner, body, reports);
    }

    // The body of a function or of an arrow. The parts of its inputs are taken first.
    whole(
        this: mut<Checker>,
        context: mut<Context>,
        owner: NodeId,
        inputs: Siblings,
        body: NodeId,
        reports: mut<Reports>,
    ): StatementId | null {
        const syntax = context.bindings.syntax();
        let divided = false;
        for (let slot: uint32 = 0; slot < inputs.count; slot += 1) {
            if (hasParts(syntax, syntax.child(syntax.child(owner, inputs.first + slot), 0))) {
                divided = true;
            }
        }
        if (!divided) {
            return this.start(context, owner, body, reports);
        }
        let children = new IdList<TypedStatement>();
        context.exits.openScope();
        let position: uint32 = 0;
        for (let slot: uint32 = 0; slot < inputs.count; slot += 1) {
            const site = context.bindings.syntax().child(owner, inputs.first + slot);
            if (context.bindings.quoted(site)) {
                continue;
            }
            position += 1;
            const pattern = context.bindings.syntax().child(site, 0);
            if (!hasParts(context.bindings.syntax(), pattern)) {
                continue;
            }
            const whole = new Whole(this.rows.locals.written(position - 1), site);
            const id = this.divided(context, pattern, whole, reports);
            if (id !== null) {
                children.append(id);
            }
        }
        const root = this.start(context, owner, body, reports);
        const site = context.bindings.syntax().span(body);
        closeScope(context, site, reports);
        if (root === null) {
            return null;
        }
        children.append(root);
        const group = this.rows.sequence(children);
        return this.rows.statement(body, group);
    }

    // The head of a round ends the loop or gives an item.
    private next(
        this: mut<Checker>,
        context: mut<Context>,
        visited: Visited,
        site: Span,
        reports: mut<Reports>,
    ): LocalId {
        if (context.exits.active) {
            go(context, routeBreak, site, reports);
            if (asks(visited.bound)) {
                fail(context, site, reports);
            }
            if (visited.waits(context, this.rows)) {
                go(context, routeClosed, site, reports);
            }
        }
        return visited.declare(context, this.rows);
    }

    private guarded(
        this: mut<Checker>,
        context: mut<Context>,
        node: NodeId,
        data: Protected,
        reports: mut<Reports>,
    ): Protect | null {
        let guard = new Guard(context, this.rows, node, data);
        const body = this.statement(context, data.body.of(node), reports);
        const handler = data.handler;
        const finalizer = data.finalizer;
        let caught: Handler | null = null;
        let last: StatementId | null = null;
        if (handler !== null) {
            const block = guard.handler(context, this.rows, handler.of(node), reports);
            const action = this.statement(context, block, reports);
            if (action !== null) {
                caught = new Handler(guard.error, action);
            }
        }
        if (finalizer !== null) {
            const block = guard.finalizer(context, this.rows, finalizer.of(node), reports);
            const outer = this.finalizerDepth;
            this.finalizerDepth = context.exits.loopDepth();
            last = this.statement(context, block, reports);
            this.finalizerDepth = outer;
        }
        guard.close(context, this.rows, reports);
        if (body === null || (handler !== null && caught === null) || (finalizer !== null && last === null)) {
            return null;
        }
        return new Protect(body, caught, last, guard.type);
    }

    private returned(
        this: mut<Checker>,
        context: mut<Context>,
        node: NodeId,
        data: Returning,
        reports: mut<Reports>,
    ): Return | null {
        const child = data.value;
        if (child === null) {
            const result = context.result;
            const kind = result === null ? kindVoid : context.headers.types().kind(result);
            if (!kind.same(kindVoid)) {
                const syntax = context.bindings.syntax();
                reports.report(
                    Finding.difference(
                        issueBODY02,
                        syntax.span(node),
                        syntax.span(this.annotation),
                        result === null ? "Void" : term(context, result),
                        "Void",
                    ),
                );
            }
            return new Return(null);
        }
        const output = this.output;
        if (is<BodyResult>(output) && output.constructing) {
            const site = context.bindings.syntax().span(child.of(node));
            reports.report(Finding.plain(issueFIELD07, site, null));
            return null;
        }
        return this.given(context, child.of(node), reports);
    }

    private given(this: mut<Checker>, context: mut<Context>, source: NodeId, reports: mut<Reports>): Return | null {
        const request = new Request(source, context.result, false);
        const id = checkExpression(context, this.rows, request, reports);
        if (id === null) {
            return null;
        }
        const known = this.output;
        const output = is<BodyResult>(known) ? known : new BodyResult(this.rows.expressions.at(id).type, known, false);
        return new Result(output, this.annotation).take(context, this.rows, source, id, reports);
    }

    // The expression behind `=>` is the result. The return has the arrow as its place.
    expression(
        this: mut<Checker>,
        context: mut<Context>,
        arrow: NodeId,
        source: NodeId,
        reports: mut<Reports>,
    ): StatementId | null {
        const reached = context.exits.active;
        const result = this.given(context, source, reports);
        const site = context.bindings.syntax().span(arrow);
        leave(context, routeReturn, site, reports);
        if (result === null) {
            return null;
        }
        const exit = this.rows.statement(arrow, result);
        this.note(exit, reached);
        return expressionBody(this.rows, source, exit);
    }

    // If the body says its result, each `return` is a way that gives a member, or it gives nothing.
    private note(this: mut<Checker>, id: StatementId, reached: boolean): void {
        const row = this.rows.statements.at(id);
        const action = row.action;
        if (is<BodyResult>(this.output) || !is<Return>(action)) {
            return;
        }
        if (!reached) {
            this.rows.abandon(id);
            return;
        }
        const value = action.value === null ? null : this.rows.expressions.at(action.value);
        const source = value === null ? null : new ReturnSource(value.type, value.node);
        appendRow(this.rows.ways, new Way(id, row.node, source));
    }

    // A body that waits here can also be closed instead of going on.
    private yielded(
        this: mut<Checker>,
        context: mut<Context>,
        node: NodeId,
        data: Evaluate,
        reports: mut<Reports>,
    ): Yielding | null {
        const element = elementType(context);
        const id = checkExpression(context, this.rows, new Request(data.expression.of(node), element, false), reports);
        const result =
            id === null ? null : new YieldSite(node, this.annotation, element).give(context, this.rows, id, reports);
        const site = context.bindings.syntax().span(node);
        go(context, routeClosed, site, reports);
        return result;
    }

    private relay(
        this: mut<Checker>,
        context: mut<Context>,
        node: NodeId,
        data: Evaluate,
        reports: mut<Reports>,
    ): Relaying | null {
        if (elementType(context) === null) {
            refuse(context, node, reports);
            return null;
        }
        const result = relayed(context, this.rows, data.expression.of(node), this.annotation, reports);
        const site = context.bindings.syntax().span(node);
        fail(context, site, reports);
        go(context, routeClosed, site, reports);
        return result;
    }

    private evaluate(
        this: mut<Checker>,
        context: mut<Context>,
        node: NodeId,
        data: Evaluate,
        reports: mut<Reports>,
    ): Evaluation | Store | Settling | Update | Extend | Combine | Sequence | Throw | Yielding | Relaying | null {
        if (data.role.same(evaluateThrow)) {
            const site = context.bindings.syntax().span(node);
            const result = thrown(context, this.rows, node, data, reports);
            leave(context, routeError, site, reports);
            return result;
        }
        if (this.finalizerDepth !== null && (data.role.same(evaluateYield) || data.role.same(evaluateRelay))) {
            const site = context.bindings.syntax().span(node);
            reports.report(Finding.plain(issueFINALLY02, site, null));
            return null;
        }
        if (data.role.same(evaluateYield)) {
            return this.yielded(context, node, data, reports);
        }
        if (data.role.same(evaluateRelay)) {
            return this.relay(context, node, data, reports);
        }
        if (!data.role.same(evaluateStatement) && !data.role.same(evaluateForUpdate)) {
            throw new Error("Expected a statement");
        }
        const source = data.expression.of(node);
        const write = new WriteSite(source, acknowledgedWrite(context, source));
        const value = context.bindings.syntax().production(write.node);
        if (is<Assignment>(value)) {
            if (hasParts(context.bindings.syntax(), value.target.of(write.node))) {
                return distribute(context, this.rows, write.node, value, reports);
            }
            if (settles(value.operator)) {
                const action = settle(context, this.rows, write.node, value, reports);
                return action === null ? null : write.check(context, this.rows, action, reports);
            }
            return write.check(context, this.rows, value, reports);
        }
        const id = checkExpression(context, this.rows, new Request(source, null, false), reports);
        return id === null ? null : new Evaluation(id);
    }

    private block(
        this: mut<Checker>,
        context: mut<Context>,
        node: NodeId,
        data: Block,
        reports: mut<Reports>,
    ): Sequence | null {
        let children = new IdList<TypedStatement>();
        const range = data.statements;
        context.exits.openScope();
        for (let i: uint32 = 0; i < range.count && !reports.stopped(); i += 1) {
            const child = context.bindings.syntax().child(node, range.first + i);
            const id = this.statement(context, child, reports);
            if (id !== null) {
                children.append(id);
            }
        }
        const site = context.bindings.syntax().span(node);
        closeScope(context, site, reports);
        return reports.stopped() ? null : this.rows.sequence(children);
    }

    private action(this: mut<Checker>, context: mut<Context>, node: NodeId, reports: mut<Reports>): Action | null {
        const syntax = context.bindings.syntax();
        const data = syntax.production(node);
        if (is<Block>(data)) {
            return this.block(context, node, data, reports);
        }
        if (is<If>(data)) {
            return this.branch(context, node, data, reports);
        }
        if (is<Switch>(data)) {
            return this.choose(context, node, data, reports);
        }
        if (is<WhileLoop>(data)) {
            const phases = new ForLoop(null, data.test, null, data.body, data.label);
            return this.loop(context, node, phases, reports);
        }
        if (is<DoLoop>(data)) {
            return this.loop(context, node, new ForLoop(null, data.test, null, data.body, data.label), reports);
        }
        if (is<ForLoop | ForEach>(data)) {
            context.exits.openScope();
            const loop = is<ForLoop>(data)
                ? this.loop(context, node, data, reports)
                : this.visit(context, node, data, reports);
            const site = context.bindings.syntax().span(node);
            closeScope(context, site, reports);
            return loop;
        }
        if (is<LoopExit | Returning>(data)) {
            const site = syntax.span(node);
            if (is<LoopExit>(data) && this.inCase && data.breaking && !data.named) {
                reports.report(Finding.plain(issueSWITCH03, site, null));
                context.exits.active = false;
                return null;
            }
            const boundary = this.finalizerDepth;
            const depth = context.exits.loopDepth();
            if (boundary !== null && (is<Returning>(data) || (depth > data.loops && depth - data.loops <= boundary))) {
                reports.report(Finding.plain(issueFINALLY01, site, null));
                context.exits.active = false;
                return null;
            }
            if (is<LoopExit>(data)) {
                return jump(context, data, site, reports);
            }
            const first = this.rows.expressions.count();
            const result = this.returned(context, node, data, reports);
            const value = result === null ? null : result.value;
            if (value !== null) {
                ended(context, this.rows, value, first, reports);
            }
            leave(context, routeReturn, site, reports);
            return result;
        }
        if (is<Protected>(data)) {
            return this.guarded(context, node, data, reports);
        }
        if (is<Binding>(data) && context.bindings.quotedConstant(node)) {
            if (!declareQuote(context, this.rows, node, reports)) {
                return null;
            }
            const children = new IdList<TypedStatement>();
            return this.rows.sequence(children);
        }
        if (is<Binding | Uninitialized>(data)) {
            const binding = declare(context, this.rows, node, data, reports);
            if (binding === null) {
                refuseLocal(context, this.rows, node);
            }
            return binding;
        }
        if (is<Evaluate>(data)) {
            return this.evaluate(context, node, data, reports);
        }
        throw new Error("Expected a statement");
    }

    statement(this: mut<Checker>, context: mut<Context>, node: NodeId, reports: mut<Reports>): StatementId | null {
        if (reports.stopped() || !reports.admitWork(chargeStatement, 1, context.bindings.syntax().span(node))) {
            return null;
        }
        const first = this.rows.expressions.count();
        const reached = context.exits.active;
        const action = this.action(context, node, reports);
        if (action === null) {
            return null;
        }
        const id = this.rows.statement(node, action);
        this.note(id, reached);
        release(context, this.rows, id, first, reports);
        return id;
    }
}

// The end of a body that gives a value is not reached. Null after a finding.
function resulting(
    context: mut<Context>,
    checker: Checker,
    body: NodeId,
    open: boolean,
    reports: mut<Reports>,
): Returned | BodyResult | null {
    const syntax = context.bindings.syntax();
    const span = syntax.span(body);
    const closing = new Span(span.key(), span.end() - 1, span.end());
    const output = checker.output;
    if (!is<BodyResult>(output)) {
        return conclude(
            context.headers.editTypes(),
            context.bindings.syntax(),
            checker.rows.ways,
            open ? closing : null,
            reports,
        );
    }
    const result = context.result;
    if (result === null) {
        throw new Error("Missing result of a body");
    }
    const kind = context.headers.types().kind(result);
    if (!open || kind.same(kindVoid)) {
        return output;
    }
    reports.report(
        Finding.difference(issueBODY01, closing, syntax.span(checker.annotation), term(context, result), "Fallthrough"),
    );
    return null;
}

// What holds at the end of every body.
function completed(
    context: mut<Context>,
    checker: owned<Checker>,
    body: NodeId,
    root: StatementId | null,
    reports: mut<Reports>,
): TypedBody | null {
    if (root === null || reports.stopped()) {
        return null;
    }
    const clean = !checker.rows.faulty() && reports.findingCount() === checker.before;
    if (!clean && !is<BodyResult>(checker.output)) {
        return null;
    }
    const open = context.exits.active && !(context.tried && avoidable(context, checker.rows, root));
    const doubted = context.flow.doubted(checker.rows);
    let given = resulting(context, checker, body, open && !doubted, reports);
    if (given === null || reports.stopped() || !clean) {
        return null;
    }
    // A refused readonly store leaves other paths to check for uninitialized fields.
    if (is<BodyResult>(given) && given.constructing && !installations(context, checker.rows, root, reports)) {
        return null;
    }
    if (reports.stopped()) {
        return null;
    }
    const empty = new TypedRows();
    let rows = move(checker.rows);
    checker.rows = move(empty);
    const modifier = suspension(context);
    const generator = modifier === null || !modifier.yields() ? null : context.bindings.definition(context.declaration);
    if (modifier !== null && generator === null) {
        ownInputs(context, rows.locals, context.bindings.syntax().span(body), reports);
    }
    const end = new BodyEnd(context.exits.active, modifier, generator);
    if (is<BodyResult>(given)) {
        return new TypedBody(move(rows), root, given, null, end);
    }
    const result = new BodyResult(given.type, is<PassingMode>(checker.output) ? checker.output : ownedPassing, false);
    return new TypedBody(move(rows), root, result, move(given), end);
}

export class ArrowBodies implements Bodies {
    constructor() {}

    arrow(context: mut<Context>, inputs: owned<TypedRows>, output: Output, reports: mut<Reports>): TypedBody | null {
        const syntax = context.bindings.syntax();
        const node = context.arrow;
        const data = node === null ? null : syntax.production(node);
        if (node === null || !is<Arrow>(data)) {
            throw new Error("Expected an arrow");
        }
        const body = data.body.of(node);
        const annotation = data.annotation === null ? node : data.annotation.of(node);
        let checker = new Checker(annotation, move(inputs), output, reports.findingCount());
        const root = checker.whole(context, node, data.parameters, body, reports);
        return completed(context, move(checker), body, root, reports);
    }
}

// The body of a declaration. `Unresolved` if it needs the result of another function first.
export function checkBody(context: mut<Context>, reports: mut<Reports>): TypedBody | Unresolved | null {
    const body = declared(context, reports);
    const open = context.trials.unresolved(reports);
    if (open !== null) {
        return open;
    }
    if (body !== null) {
        compilerPlaces(context, body, reports);
    }
    return move(body);
}

function declared(context: mut<Context>, reports: mut<Reports>): TypedBody | null {
    const syntax = context.bindings.syntax();
    const definition = context.bindings.definition(context.declaration);
    const data = syntax.production(definition);
    if (!is<Routine>(data) && !is<Constructor>(data) && !is<ComputedFunction>(data)) {
        throw new Error("Expected a function with a body");
    }
    const body = bodyOf(syntax, definition);
    if (body === null) {
        throw new Error("Expected a function with a body");
    }
    const result = is<Routine>(data) ? data.result : is<ComputedFunction>(data) ? data.annotation : null;
    const annotation = result !== null ? result.of(definition) : context.bindings.nameNode(context.declaration);
    let inputs = new TypedRows();
    const output = bindInputs(context, data, inputs);
    let checker = new Checker(annotation, move(inputs), output, reports.findingCount());
    const written = parameters(syntax, definition);
    if (written === null) {
        throw new Error("Missing inputs");
    }
    const root = checker.whole(context, definition, written, body, reports);
    return completed(context, move(checker), body, root, reports);
}
