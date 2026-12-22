import { IdList } from "../base/id-list.js";
import { issueNUM03 } from "../diagnostics/codes.js";
import { chargeCandidate, chargeExpression } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { ClassValue } from "../names/symbol.js";
import { Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, popRow, rowCount } from "../platform/list.js";
import { ClassHeader } from "../signatures/publication.js";
import { Binary, Call, Conditional, Construct, Member, Unary } from "../syntax/expression.js";
import type { NodeId } from "../syntax/node.js";
import { binaryLogicalAnd, binaryLogicalOr, unaryLogicalNot } from "../syntax/operation-roles.js";
import { Identifier } from "../syntax/production.js";
import { comparison, shift } from "../syntax/operators.js";
import { kindFloat64, kindInt32, kindUInt32 } from "../types/domains.js";
import { modeChecked } from "../types/operators.js";
import type { TypedRows } from "./body.js";
import { CheckedCall, DeclaredCall, Invocation, LiteralInput, type Selection, ungroup } from "./calls.js";
import { type Context, type Expectation } from "./context.js";
import { ScalarCall } from "./conversions.js";
import { Calculation, Conversion, DefaultObject, type ExpressionId, Faulty, type TypedExpression, UnaryCalculation } from "./expressions.js";
import { Explicit } from "./transfers.js";
import { instanceMember, member, SelectField } from "./members.js";
import { writtenNumber } from "./literals.js";
import { faulty, Operands, Request } from "./operands.js";
import { binaryOperator } from "./operators.js";

class Prefix implements ImplicitlyCopyable {
    readonly request: Request;
    readonly unary: Unary;

    constructor(request: Request, unary: Unary) {
        this.request = request;
        this.unary = unary;
    }
}

// A bare number has no effects and can wait until the other operand supplies its domain.
class Pair implements ImplicitlyCopyable {
    readonly request: Request;
    readonly data: Binary;
    readonly rightFirst: boolean;
    readonly second: Expectation;

    constructor(request: Request, data: Binary, rightFirst: boolean, second: Expectation) {
        this.request = request;
        this.data = data;
        this.rightFirst = rightFirst;
        this.second = second;
    }
}

class Joined implements ImplicitlyCopyable {
    readonly pair: Pair;
    readonly first: ExpressionId;

    constructor(pair: Pair, first: ExpressionId) {
        this.pair = pair;
        this.first = first;
    }
}

class Alternatives implements ImplicitlyCopyable {
    readonly node: NodeId;

    constructor(node: NodeId) { this.node = node; }
}

class Apply implements ImplicitlyCopyable {
    readonly invocation: Invocation;
    readonly target: Selection;
    readonly priorChecks: uint32;

    constructor(invocation: Invocation, target: Selection, priorChecks: uint32) {
        this.invocation = invocation;
        this.target = target;
        this.priorChecks = priorChecks;
    }
}

class Method implements ImplicitlyCopyable {
    readonly invocation: Invocation;
    readonly name: NodeId;

    constructor(invocation: Invocation, name: NodeId) {
        this.invocation = invocation;
        this.name = name;
    }
}

type Task = Method | Request | LiteralInput | SelectField | Prefix | Pair | Joined | Alternatives | Apply;

class Spine {
    private pending: List<Task>;
    private results: IdList<TypedExpression>;
    private checks: uint32;

    constructor() {
        this.pending = createList<Task>();
        this.results = new IdList<TypedExpression>();
        this.checks = 0;
    }

    private push(this: mut<Spine>, task: Task): void { appendRow(this.pending, task); }

    private pair(this: mut<Spine>, context: Context, request: Request, data: Binary): void {
        const types = context.headers.types();
        const syntax = context.bindings.syntax();
        const operator = binaryOperator(data.operator);
        const left = data.left.of(request.node);
        const right = data.right.of(request.node);
        const shifted = operator !== null && shift(operator);
        const logical = data.operator.same(binaryLogicalAnd) || data.operator.same(binaryLogicalOr);
        const first = writtenNumber(syntax, left);
        const second = writtenNumber(syntax, right);
        const reverse = !shifted && !logical && first !== null && second === null;
        let expected: Expectation = null;
        if (operator !== null && !comparison(operator) && request.expected !== null
            && types.kind(request.expected).numeric()) expected = request.expected;
        if (!shifted && first !== null && second !== null && expected === null) {
            expected = types.existingPrimitive(first.floating || second.floating ? kindFloat64 : kindInt32);
        }
        const later = shifted ? types.existingPrimitive(kindUInt32) : expected;
        this.push(new Pair(request, data, reverse, later));
        this.push(request.child(reverse ? right : left, expected));
    }

    private next(this: mut<Spine>, context: Context, rows: TypedRows, task: Pair): void {
        const first = this.results.pop();
        const request = task.request;
        const other = task.rightFirst ? task.data.left.of(request.node) : task.data.right.of(request.node);
        const type = rows.expressions.at(first).type;
        const operator = binaryOperator(task.data.operator);
        let expected = task.second;
        if ((operator === null || !shift(operator)) && context.headers.types().kind(type).numeric()
            && writtenNumber(context.bindings.syntax(), other) !== null) expected = type;
        this.push(new Joined(task, first));
        this.push(request.child(other, expected));
    }

    private call(this: mut<Spine>, context: Context, rows: mut<TypedRows>, request: Request,
        data: Call | Construct, reports: mut<Reports>): void {
        const syntax = context.bindings.syntax();
        if (!reports.admitWork(chargeCandidate, 1, syntax.span(request.node))) return;
        const invocation = new Invocation(request.node, data, request.checked, request.expected);
        if (is<Construct>(data)) {
            const selected = invocation.construct(context, data, reports);
            if (is<DefaultObject>(selected)) {
                const header = context.headers.at(selected.owner);
                if (!is<ClassHeader>(header)) throw new Error("Missing default constructor type");
                this.results.append(rows.expression(request.node, header.type, selected));
            } else this.arguments(context, rows, invocation, selected);
            return;
        }
        const callee = data.callee.of(request.node);
        const site = ungroup(syntax, callee);
        const form = syntax.production(site);
        if (!is<Member>(form)) {
            const selected = invocation.select(context, rows.locals, callee, reports);
            this.arguments(context, rows, invocation, selected);
            return;
        }
        const receiver = form.receiver.of(site);
        const name = form.name.of(site);
        const root = ungroup(syntax, receiver);
        const binding = is<Identifier>(syntax.production(root)) ? context.bindings.value(root) : null;
        if (is<ClassValue>(binding)) {
            const id = member(context, binding.owner, name, true, reports);
            const selected = id === null ? null : invocation.declared(context, id, null, null, reports);
            this.arguments(context, rows, invocation, selected);
        } else {
            this.push(new Method(invocation, name));
            this.push(request.child(receiver, null));
        }
    }

    private method(this: mut<Spine>, context: Context, rows: mut<TypedRows>, task: Method,
        reports: mut<Reports>): void {
        const receiver = this.results.pop();
        const value: TypedExpression = rows.expressions.at(receiver);
        const id = is<Faulty>(value.meaning) ? null : instanceMember(context, value.type, task.name, reports);
        const target = id === null ? null : task.invocation.declared(context, id, receiver, null, reports);
        this.arguments(context, rows, task.invocation, target);
    }

    private arguments(this: mut<Spine>, context: Context, rows: mut<TypedRows>, invocation: Invocation,
        target: Selection | null): void {
        if (target === null) {
            this.results.append(faulty(context, rows, invocation.node));
            return;
        }
        const prior = this.checks;
        this.push(new Apply(invocation, target, prior));
        for (let remaining = invocation.count(); remaining > 0; remaining -= 1) {
            const node = invocation.argument(context.bindings.syntax(), remaining - 1);
            if (is<DeclaredCall>(target)) {
                const input = target.input(context, remaining - 1);
                const literal = writtenNumber(context.bindings.syntax(), node);
                if (literal === null) this.push(new Request(node, input.type, invocation.checked));
                else this.push(new LiteralInput(node, input, literal));
            } else if (is<ScalarCall>(target)) this.push(new Request(node, target.input(context, node), invocation.checked));
            else this.push(new Request(node, invocation.expected, is<CheckedCall>(target) || invocation.checked));
        }
    }

    private visit(this: mut<Spine>, context: mut<Context>, rows: mut<TypedRows>, request: Request,
        reports: mut<Reports>): void {
        const syntax = context.bindings.syntax();
        const node = request.node;
        if (!reports.admitWork(chargeExpression, 1, syntax.span(node))) return;
        const data = syntax.production(node);
        if (writtenNumber(syntax, node) !== null) {
            this.results.append(request.number(context, rows, reports));
        } else if (is<Binary>(data)) {
            this.pair(context, request, data);
        } else if (is<Unary>(data)) {
            this.push(new Prefix(request, data));
            const expected = data.operator.same(unaryLogicalNot) ? null : request.expected;
            this.push(request.child(data.operand.of(node), expected));
        } else if (is<Conditional>(data)) {
            this.push(new Alternatives(node));
            this.push(request.child(data.alternative.of(node), request.expected));
            this.push(request.child(data.consequent.of(node), request.expected));
            this.push(request.child(data.test.of(node), null));
        } else if (is<Member>(data)) {
            this.push(new SelectField(node, data.name.of(node)));
            this.push(request.child(data.receiver.of(node), null));
        } else if (is<Call | Construct>(data)) {
            this.call(context, rows, request, data, reports);
        } else {
            this.results.append(request.leaf(context, rows, reports));
        }
    }

    private apply(this: mut<Spine>, context: Context, rows: mut<TypedRows>, call: Apply,
        reports: mut<Reports>): ExpressionId {
        const target = call.target;
        const node = call.invocation.node;
        if (is<Explicit>(target)) {
            const result = target.select(context, rows, this.results.pop(), reports);
            return result === null ? faulty(context, rows, node) : result;
        }
        if (is<CheckedCall>(target)) {
            const result = this.results.pop();
            const protectedValue = this.checks !== call.priorChecks;
            this.checks = call.priorChecks;
            if (protectedValue || is<Faulty>(rows.expressions.at(result).meaning)) return result;
            reports.report(Finding.plain(issueNUM03, context.bindings.syntax().span(node), null));
            return faulty(context, rows, node);
        }
        if (is<ScalarCall>(target)) {
            const operand = this.results.pop();
            if (is<Faulty>(rows.expressions.at(operand).meaning)) return faulty(context, rows, node);
            const converted = target.select(context, rows, operand, reports);
            return converted === null ? faulty(context, rows, node) : converted;
        }
        let inputs = new IdList<TypedExpression>();
        const count = call.invocation.count();
        for (let i: uint32 = 0; i < count; i += 1) inputs.append(this.results.pop());
        inputs.reverse();
        let valid = target.acceptsReceiver(context, rows, reports);
        for (let i: uint32 = 0; i < count; i += 1) {
            const argument = rows.expressions.at(inputs.at(i));
            const source = call.invocation.argument(context.bindings.syntax(), i);
            if (!target.grant(context, i).accepts(context, rows, argument, reports)
                || !target.input(context, i).fits(context, source, argument.type, reports)) {
                valid = false;
            }
            if (reports.stopped()) break;
        }
        if (!valid) return faulty(context, rows, node);
        const selected = rows.call(target.target, target.receiver, inputs);
        return rows.expression(node, target.result, selected);
    }

    private finish(this: mut<Spine>, context: mut<Context>, rows: mut<TypedRows>, task: Prefix | Joined | Alternatives | Apply | SelectField,
        reports: mut<Reports>): ExpressionId {
        if (is<Apply>(task)) return this.apply(context, rows, task, reports);
        const value = this.results.pop();
        if (is<SelectField>(task)) {
            const field = task.select(context, rows, value, reports);
            return field === null ? faulty(context, rows, task.node) : field;
        }
        if (is<Prefix>(task)) return task.request.unary(context, rows, task.unary, value, reports);
        if (is<Joined>(task)) {
            const pair = task.pair;
            const inputs = pair.rightFirst ? new Operands(value, task.first) : new Operands(task.first, value);
            return inputs.binary(context, rows, pair.request, pair.data, reports);
        }
        const arms = new Operands(this.results.pop(), value);
        return arms.choice(context, rows, task.node, this.results.pop(), reports);
    }

    run(this: mut<Spine>, context: mut<Context>, rows: mut<TypedRows>, request: Request,
        reports: mut<Reports>): ExpressionId | null {
        this.push(request);
        while (rowCount(this.pending) !== 0) {
            const task = popRow(this.pending);
            if (is<Request>(task)) this.visit(context, rows, task, reports);
            else if (is<Method>(task)) this.method(context, rows, task, reports);
            else if (is<Pair>(task)) this.next(context, rows, task);
            else if (is<LiteralInput>(task)) {
                if (!reports.admitWork(chargeExpression, 1, context.bindings.syntax().span(task.node))) return null;
                const fitted = task.fit(context, rows, reports);
                this.results.append(fitted === null ? faulty(context, rows, task.node) : fitted);
            } else {
                const before = rows.expressions.count();
                const result = this.finish(context, rows, task, reports);
                const meaning = rows.expressions.at(result).meaning;
                if (result.position >= before && is<Calculation>(meaning) && meaning.operation.policy.same(modeChecked)) this.checks += 1;
                if (result.position >= before && is<UnaryCalculation>(meaning) && meaning.operation.policy.same(modeChecked)) this.checks += 1;
                if (result.position >= before && is<Conversion>(meaning) && meaning.policy.same(modeChecked)) this.checks += 1;
                this.results.append(result);
            }
            if (reports.stopped()) return null;
        }
        if (this.results.count() !== 1) throw new Error("Expression did not produce one typed result");
        return this.results.pop();
    }
}

export function checkExpression(context: mut<Context>, rows: mut<TypedRows>, request: Request,
    reports: mut<Reports>): ExpressionId | null {
    let spine = new Spine();
    return spine.run(context, rows, request, reports);
}
