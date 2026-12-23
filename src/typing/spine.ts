import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { issueCALL06, issueSIG01 } from "../diagnostics/codes.js";
import { chargeCandidate, chargeExpression } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { routeClosed } from "../flow/routes.js";
import { CoreDeclaration } from "../names/core.js";
import { spelling } from "../names/declaration.js";
import { ClassValue, Family } from "../names/symbol.js";
import { Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, popRow, rowCount } from "../platform/list.js";
import { ArrayLiteral, Arrow, Binary, Call, Conditional, Construct, Index, Member, Template, Unary } from "../syntax/expression.js";
import { binaryCoalesce, binaryLogicalAnd, binaryLogicalOr, unaryAwait, unaryGroupedExpression, unaryLogicalNot } from "../syntax/operation-roles.js";
import type { NodeId } from "../syntax/node.js";
import { FieldHeader } from "../signatures/publication.js";
import { bits, comparison, shift } from "../syntax/operators.js";
import { Kind, kindFloat64, kindInt32, kindNever, kindUInt32, kindVoid, kindMap } from "../types/domains.js";
import { builtLock } from "../types/operations.js";
import { modeChecked } from "../types/operators.js";
import type { TypedRows } from "./body.js";
import { Collection, measured, placed, Subscript, wanted, lentElement } from "./arrays.js";
import { FunctionValue, noteFunction } from "./callables.js";
import { ArrowSite } from "./captures.js";
import { coalesce } from "./coalesce.js";
import { CheckedCall, DeclaredCall, Invocation, LiteralInput, operatorSite, OperatorUse, type Selection, ungroup } from "./calls.js";
import { PartialCall } from "./callee.js";
import { type Context, type Expectation } from "./context.js";
import { ScalarCall } from "./conversions.js";
import { canFail, NewError } from "./errors.js";
import { fail, go } from "./exits.js";
import { bound } from "./effects.js";
import { acknowledged, performed, refused } from "./externals.js";
import { guardName, misplacedLock } from "./guards.js";
import { Awaiting, Calculation, Conversion, DefaultObject, DirectCall, type ExpressionId, Faulty, Required, type TypedExpression,
    UnaryCalculation } from "./expressions.js";
import { faulty } from "./findings.js";
import { refine } from "./places.js";
import { Explicit } from "./transfers.js";
import { fixedInput, LeftOut, operatorOverloads, Overloads } from "./overloads.js";
import { Pattern } from "./patterns.js";
import { Apply } from "./application.js";
import { Alternatives, Arms, FirstElement, Joined, Listed, Method, Otherwise, Pair, Prefix, Ready, Require, type Task, Then,
    Through, Weave, Selector } from "./tasks.js";
import { Receiver, requiredMembers } from "./interfaces.js";
import { instanceMember, member, SelectField, entryName } from "./members.js";
import { domainFloat64, type NumericDomain } from "../names/standard.js";
import { Peers } from "./peers.js";
import { woven } from "./joining.js";
import { offered } from "./offers.js";
import { hasPayload, ResourceMember, ResourceUse } from "./resources.js";
import { writtenNumber } from "./literals.js";
import { waiting, waitingArrow } from "./waiting.js";
import { Operands, Request } from "./operands.js";
import { binaryOperator } from "./operators.js";
import { recall } from "./static.js";

// The element that has been evaluated before the others.
class Known implements ImplicitlyCopyable {
    readonly id: ExpressionId;
    readonly position: uint32;

    constructor(id: ExpressionId, position: uint32) {
        this.id = id;
        this.position = position;
    }
}

class Spine {
    private pending: List<Task>;
    private results: IdList<TypedExpression>;
    private checks: uint32;
    private forks: List<Arms>;
    private failing: boolean;
    private peers: Peers;
    // The call that may take a lock.
    private readonly locking: NodeId | null;
    // The receiver of the member that is being read.
    private base: NodeId | null;

    constructor(locking: NodeId | null) {
        this.locking = locking;
        this.base = null;
        this.pending = createList<Task>();
        this.results = new IdList<TypedExpression>();
        this.forks = createList<Arms>();
        this.peers = new Peers();
        this.checks = 0;
        this.failing = false;
    }

    private push(this: mut<Spine>, task: Task): void { appendRow(this.pending, task); }

    private pair(this: mut<Spine>, context: Context, request: Request, data: Binary, reports: mut<Reports>): void {
        const types = context.headers.types();
        const syntax = context.bindings.syntax();
        const operator = binaryOperator(data.operator);
        const left = data.left.of(request.node);
        const right = data.right.of(request.node);
        if (data.operator.same(binaryCoalesce)) {
            this.push(new Pair(request, data, false, request.expected));
            this.push(request.child(left, request.expected));
            return;
        }
        const shifted = operator !== null && shift(operator);
        const logical = data.operator.same(binaryLogicalAnd) || data.operator.same(binaryLogicalOr);
        const first = this.peers.inspect(syntax, left, reports);
        if (reports.stopped()) return;
        const second = this.peers.inspect(syntax, right, reports);
        if (reports.stopped()) return;
        const reverse = !shifted && !logical && first !== null && second === null;
        let expected: Expectation = null;
        if (operator !== null && !comparison(operator) && request.expected !== null
            && types.kind(request.expected).numeric()) expected = request.expected;
        const whole = operator !== null && bits(operator) && request.expected !== null;
        if (whole) expected = request.expected;
        if (!shifted && first !== null && second !== null && expected === null) {
            expected = types.existingPrimitive(first.same(domainFloat64) || second.same(domainFloat64) ? kindFloat64 : kindInt32);
        }
        // An operation on bits hands its type on. Otherwise an operand has none unless it is written in literals.
        const later = shifted ? types.existingPrimitive(kindUInt32) : whole || (reverse ? first : second) !== null ? expected : null;
        this.push(new Pair(request, data, reverse, later));
        this.push(request.child(reverse ? right : left, whole || (reverse ? second : first) !== null ? expected : null));
    }

    private next(this: mut<Spine>, context: mut<Context>, rows: mut<TypedRows>, task: Pair, reports: mut<Reports>): void {
        const first = this.results.pop();
        const role = task.data.operator;
        if (role.same(binaryCoalesce)) {
            const request = task.request;
            const other = request.arm(task.data.right.of(request.node), request.expected);
            const choice = coalesce(context, rows, first, other, reports);
            if (choice === null) {
                this.results.append(faulty(context, rows, request.node));
                return;
            }
            let arms = new Arms(context, rows, choice.test, reports);
            arms.enter(context, true);
            this.results.append(choice.test);
            this.results.append(choice.present);
            appendRow(this.forks, move(arms));
            this.push(new Alternatives(request));
            this.push(new Otherwise(choice.fallback));
            return;
        }
        if (role.same(binaryLogicalAnd) || role.same(binaryLogicalOr)) {
            let arms = new Arms(context, rows, first, reports);
            arms.short(context, role.same(binaryLogicalOr), reports);
            appendRow(this.forks, move(arms));
        }
        const request = task.request;
        const other = task.rightFirst ? task.data.left.of(request.node) : task.data.right.of(request.node);
        const type = rows.expressions.at(first).type;
        const operator = binaryOperator(task.data.operator);
        const declared = operatorOverloads(context, operator, type, null);
        if (declared !== null && (writtenNumber(context.bindings.syntax(), other) !== null || waitingArrow(context, other) !== null)) {
            const site = operatorSite(request.node, request.checked);
            this.declared(new OperatorUse(site, declared, task.rightFirst ? null : first, task.rightFirst ? first : null));
            return;
        }
        let expected = task.second;
        if (declared !== null) expected = this.peers.at(other) === null ? null : fixedInput(context, declared, task.rightFirst ? 0 : 1);
        else if ((operator === null || !shift(operator)) && context.headers.types().kind(type).numeric()
            && this.peers.at(other) !== null) expected = type;
        this.push(new Joined(task, first));
        this.push(request.child(other, expected));
    }

    // The operands lie on the stack in source order. One that waits is not there yet.
    private declared(this: mut<Spine>, use: OperatorUse): void {
        if (use.left !== null) this.results.append(use.left);
        if (use.right !== null) this.results.append(use.right);
        const prior = this.checks;
        this.push(new Apply(use.invocation, use.overloads, prior));
    }

    private call(this: mut<Spine>, context: mut<Context>, rows: mut<TypedRows>, request: Request,
        data: Call | Construct, reports: mut<Reports>): void {
        const syntax = context.bindings.syntax();
        if (!reports.admitWork(chargeCandidate, 1, syntax.span(request.node))) return;
        const invocation = new Invocation(request.node, request.node, data, request.checked, request.expected);
        if (is<Construct>(data)) this.construct(context, rows, invocation, data, reports);
        else this.invoke(context, rows, invocation, data, reports);
    }

    private construct(this: mut<Spine>, context: mut<Context>, rows: mut<TypedRows>, invocation: Invocation, data: Construct,
        reports: mut<Reports>): void {
        const selected = invocation.construct(context, rows, data, reports);
        if (!is<DefaultObject>(selected)) {
            this.arguments(context, rows, invocation, selected, reports);
            return;
        }
        if (invocation.acknowledged()) {
            const syntax = context.bindings.syntax();
            reports.report(refused(syntax, invocation.call, syntax.span(invocation.node)));
            this.results.append(faulty(context, rows, invocation.node));
        } else this.results.append(rows.expression(invocation.node, selected.type, selected));
    }

    private invoke(this: mut<Spine>, context: mut<Context>, rows: mut<TypedRows>, invocation: Invocation, data: Call,
        reports: mut<Reports>): void {
        const syntax = context.bindings.syntax();
        const callee = data.callee.of(invocation.call);
        const site = ungroup(syntax, callee);
        const form = syntax.production(site);
        const direct = context.bindings.named(site);
        if (direct || !is<Member>(form)) {
            const name = direct ? context.bindings.value(site) : null;
            if (!is<Family | CoreDeclaration>(name)) {
                this.push(new Through(invocation, callee));
                this.push(new Request(callee, null, invocation.checked,false));
                return;
            }
            if (is<CoreDeclaration>(name) && name.isUnsafeOperation()) {
                this.acknowledge(context, rows, invocation, reports);
                return;
            }
            if (is<CoreDeclaration>(name) && name.isComptimeOperation()) {
                if (invocation.arity(syntax, callee, 1, reports)) {
                    this.push(new Require(invocation.node, name, rows.expressions.count()));
                    this.push(new Request(invocation.argument(syntax, 0), invocation.expected, invocation.checked,false));
                } else this.results.append(faulty(context, rows, invocation.node));
                return;
            }
            const selected = invocation.select(context, callee, reports);
            if (is<Explicit>(selected) && this.taken(context, rows, invocation, selected, reports)) return;
            this.arguments(context, rows, invocation, selected, reports);
            return;
        }
        const receiver = form.receiver.of(site);
        const name = form.name.of(site);
        const root = ungroup(syntax, receiver);
        const binding = context.bindings.named(root) ? context.bindings.value(root) : null;
        if (context.bindings.indexFactory(invocation.call) !== null) {
            const selected = invocation.factory(context, callee, reports);
            this.arguments(context, rows, invocation, selected, reports);
        } else if (is<CoreDeclaration>(binding) && binding.hasMembers()) {
            const selected = invocation.named(context, binding, name, reports);
            this.arguments(context, rows, invocation, selected, reports);
        } else if (is<ClassValue>(binding)) {
            const id = member(context, binding.owner, name, true, reports);
            const selected = id === null ? null : invocation.chosen(context, id, null, null, reports);
            this.arguments(context, rows, invocation, selected, reports);
        } else {
            this.base = root;
            this.push(new Method(invocation, site, name));
            this.push(new Request(receiver, null, invocation.checked,false));
        }
    }

    // `unsafe(() => call)` is the call itself, at this place.
    private acknowledge(this: mut<Spine>, context: mut<Context>, rows: mut<TypedRows>, whole: Invocation,
        reports: mut<Reports>): void {
        const inner = acknowledged(context, whole, reports);
        const data = inner === null ? null : context.bindings.syntax().production(inner.call);
        if (inner !== null && is<Call>(data)) this.invoke(context, rows, inner, data, reports);
        else if (inner !== null && is<Construct>(data)) this.construct(context, rows, inner, data, reports);
        else this.results.append(faulty(context, rows, whole.node));
    }

    // `[a, b]`. Without a type from its place, the first element that is no bare number gives the type of all.
    private literal(this: mut<Spine>, context: mut<Context>, rows: mut<TypedRows>, listed: Listed,
        reports: mut<Reports>): void {
        const syntax = context.bindings.syntax();
        const request = listed.request;
        const data = listed.data;
        const node = request.node;
        const count = data.elements.count;
        const array = wanted(context.headers.types(), request.expected);
        if (array !== null) {
            this.elements(context, rows, listed, placed(context, node, array, count, reports), null);
            return;
        }
        const lent = lentElement(context.headers.types(), request.expected);
        if (lent !== null) {
            const target = measured(context, lent, count);
            this.elements(context, rows, listed, target, null);
            return;
        }
        let domain: NumericDomain | null = null;
        for (let i: uint32 = 0; i < count; i += 1) {
            const element = syntax.child(node, data.elements.first + i);
            const number = this.peers.inspect(syntax, element, reports);
            if (reports.stopped()) return;
            if (number === null) {
                this.push(new FirstElement(listed, i));
                this.push(request.child(element, null));
                return;
            }
            if (domain === null || number.same(domainFloat64)) domain = number;
        }
        if (domain === null) {
            reports.report(Finding.plain(issueCALL06, syntax.span(node), null));
            this.results.append(faulty(context, rows, node));
            return;
        }
        const element = context.headers.types().existingPrimitive(new Kind(domain));
        const target = measured(context, element, count);
        this.elements(context, rows, listed, target, null);
    }

    // The index of an element, or the key of an entry. The receiver says which type it has.
    private select(this: mut<Spine>, context: Context, rows: TypedRows, task: Selector): void {
        const types = context.headers.types();
        const receiver = rows.expressions.at(this.results.at(this.results.count() - 1)).type;
        const key = types.kind(receiver).same(kindMap);
        this.push(task.request.child(task.index, key ? types.argument(receiver, 0) : types.existingPrimitive(kindUInt32)));
    }

    private alike(this: mut<Spine>, context: mut<Context>, rows: mut<TypedRows>, first: FirstElement, reports: mut<Reports>): void {
        const id = this.results.pop();
        const value: TypedExpression = rows.expressions.at(id);
        const nothing = context.headers.types().kind(value.type).same(kindVoid);
        if (nothing) reports.report(Finding.plain(issueSIG01, context.bindings.syntax().span(value.node), null));
        const collection = nothing || is<Faulty>(value.meaning) ? null : measured(context, value.type, first.array.data.elements.count);
        this.elements(context, rows, first.array, collection, new Known(id, first.position));
    }

    private elements(this: mut<Spine>, context: Context, rows: mut<TypedRows>, listed: Listed,
        target: Collection | null, known: Known | null): void {
        const request = listed.request;
        const data = listed.data;
        const node = request.node;
        if (target === null) {
            this.results.append(faulty(context, rows, node));
            return;
        }
        const invocation = new Invocation(node, node, data.elements, request.checked, null);
        const prior = this.checks;
        this.push(new Apply(invocation, target, prior));
        for (let i = data.elements.count; i > 0; i -= 1) {
            if (known !== null && known.position === i - 1) this.push(new Ready(known.id));
            else {
                const element = invocation.argument(context.bindings.syntax(), i - 1);
                this.push(request.child(element, target.input.type));
            }
        }
    }

    // An operation of a library type. A lock needs its own place.
    private operate(this: mut<Spine>, context: mut<Context>, rows: mut<TypedRows>, task: Method, target: ResourceMember,
        reports: mut<Reports>): void {
        const call = task.invocation.call;
        let selected = task.invocation.member(context, rows, task.callee, target, reports);
        const locking = this.locking;
        if (selected !== null && target.offer.form.operation.same(builtLock) && (locking === null || !locking.same(call))) {
            misplacedLock(context, call, reports);
            selected = null;
        }
        this.arguments(context, rows, task.invocation, selected, reports);
    }

    private method(this: mut<Spine>, context: mut<Context>, rows: mut<TypedRows>, task: Method,
        reports: mut<Reports>): void {
        const receiver = this.results.pop();
        const value: TypedExpression = rows.expressions.at(receiver);
        const written = spelling(context.bindings.syntax(), task.name);
        const faulted = is<Faulty>(value.meaning);
        const offer = faulted ? null : offered(context.headers.types(), value.type, written);
        if (offer !== null && !offer.property) {
            this.operate(context, rows, task, new ResourceMember(offer, receiver), reports);
            return;
        }
        const inside = offer !== null || (!faulted && hasPayload(context.headers.types(), value.type, written));
        const supplied = new Receiver(receiver, value.type, null);
        const bound = faulted || inside ? null : requiredMembers(context, supplied, task.name, rows.requirements, reports);
        if (bound !== null) {
            const choices = new Overloads(bound, null, null, null, new LeftOut(null, null));
            if (bound.count() > 1) {
                this.arguments(context, rows, task.invocation, choices, reports);
                return;
            }
            const only = choices.choice(context.bindings, rows, 0);
            const call = task.invocation.declared(context, only.declaration, only.receiver, null, reports);
            this.arguments(context, rows, task.invocation, call, reports);
            return;
        }
        const id = faulted || inside ? null : instanceMember(context, value.type, task.name, reports);
        if (inside || (id !== null && is<FieldHeader>(context.headers.at(id)))) {
            const field = new SelectField(task.callee, task.name).select(context, rows, receiver, reports);
            const place = field === null ? faulty(context, rows, task.callee) : field;
            const refined = refine(context, rows, place);
            this.results.append(noteFunction(context, rows, refined));
            this.through(context, rows, new Through(task.invocation, task.callee), reports);
            return;
        }
        const target = id === null ? null : task.invocation.chosen(context, id, supplied, null, reports);
        this.arguments(context, rows, task.invocation, target, reports);
    }

    // Calls the value that has just been evaluated.
    private through(this: mut<Spine>, context: Context, rows: mut<TypedRows>, task: Through, reports: mut<Reports>): void {
        const callee = this.results.pop();
        const target = task.invocation.through(context, rows, task.callee, callee, reports);
        this.arguments(context, rows, task.invocation, target, reports);
    }

    // `move(arrow)` is one expression, because the arrow takes its captures.
    private taken(this: mut<Spine>, context: mut<Context>, rows: mut<TypedRows>, invocation: Invocation, target: Explicit,
        reports: mut<Reports>): boolean {
        const arrow = ungroup(context.bindings.syntax(), target.source);
        if (!target.moving || !is<Arrow>(context.bindings.syntax().production(arrow))) return false;
        this.results.append(new ArrowSite(arrow, invocation.node, true).check(context, rows, invocation.expected, reports));
        return true;
    }

    private arguments(this: mut<Spine>, context: Context, rows: mut<TypedRows>, invocation: Invocation,
        target: Selection | null, reports: mut<Reports>): void {
        const wrong = target !== null && invocation.acknowledged() && !is<PartialCall | Overloads | DeclaredCall>(target);
        if (wrong) {
            const syntax = context.bindings.syntax();
            reports.report(refused(syntax, invocation.call, syntax.span(invocation.node)));
        }
        if (target === null || wrong) {
            this.results.append(faulty(context, rows, invocation.node));
            return;
        }
        const prior = this.checks;
        this.push(new Apply(invocation, target, prior));
        for (let remaining = invocation.count(); remaining > 0; remaining -= 1) {
            const node = invocation.argument(context.bindings.syntax(), remaining - 1);
            const position = remaining - 1;
            if (is<PartialCall | Overloads>(target)) {
                if (waiting(context, target, invocation, position) !== null) continue;
                const pattern = is<PartialCall>(target) ? target.input(context, position) : null;
                const known = pattern === null || context.headers.types().open(pattern) ? null : pattern;
                this.push(new Request(node, known, invocation.checked,known === null));
            } else if (is<Collection>(target)) this.push(new Request(node, target.input.type, invocation.checked,false));
            else if (is<DeclaredCall | FunctionValue | NewError | ResourceUse>(target)) {
                const input = is<NewError>(target) ? target.input : is<ResourceUse>(target) ? target.expected(context, node, position)
                    : is<DeclaredCall>(target) ? target.input(context, position) : target.input(context, position);
                const literal = writtenNumber(context.bindings.syntax(), node);
                if (literal === null) this.push(new Request(node, input.type, invocation.checked,false));
                else this.push(new LiteralInput(node, input, literal));
            } else if (is<Pattern>(target)) this.push(new Request(node, null, invocation.checked,false));
            else if (is<ScalarCall>(target)) this.push(new Request(node, target.input(context, node), invocation.checked,false));
            else {
                // The type of `copy(2)` comes from its operand alone.
                const outer = is<CheckedCall>(target);
                this.push(new Request(node, outer ? invocation.expected : null, outer || invocation.checked,false));
            }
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
            this.pair(context, request, data, reports);
        } else if (is<Unary>(data)) {
            this.push(new Prefix(request, data));
            const own = data.operator.same(unaryLogicalNot) || data.operator.same(unaryAwait);
            const operand = data.operand.of(node);
            const group = data.operator.same(unaryGroupedExpression);
            this.push(group ? request.arm(operand, request.expected) : request.child(operand, own ? null : request.expected));
        } else if (is<Conditional>(data)) {
            const yes = request.arm(data.consequent.of(node), request.expected);
            const no = request.arm(data.alternative.of(node), request.expected);
            this.push(new Alternatives(request));
            this.push(new Then(yes, no));
            this.push(request.child(data.test.of(node), null));
        } else if (is<Index>(data)) {
            this.push(new Subscript(node));
            this.push(new Selector(request, data.index.of(node)));
            this.push(request.child(data.receiver.of(node), null));
        } else if (is<Member>(data) && !context.bindings.pointed(node)) {
            const receiver = data.receiver.of(node);
            this.base = ungroup(syntax, receiver);
            this.push(new SelectField(node, data.name.of(node)));
            this.push(request.child(receiver, null));
        } else if (is<Call | Construct>(data)) {
            this.call(context, rows, request, data, reports);
        } else if (is<Template>(data)) {
            this.push(new Weave(node, data.parts.count));
            for (let i = data.parts.count; i > 0; i -= 1) this.push(request.child(syntax.child(node, data.parts.first + i - 1), null));
        } else if (is<ArrayLiteral>(data)) {
            this.literal(context, rows, new Listed(request, data), reports);
        } else if (is<Arrow>(data)) {
            this.results.append(new ArrowSite(node, node, false).check(context, rows, request.expected, reports));
        } else {
            const name = request.leaf(context, rows, reports);
            const guard = guardName(context, rows, name, this.base, reports);
            const value = entryName(context, rows, guard, this.base, reports);
            const refined = refine(context, rows, value);
            this.results.append(noteFunction(context, rows, refined));
        }
    }

    // Both operands are there. `value` is the one that came last.
    private joined(this: mut<Spine>, context: mut<Context>, rows: mut<TypedRows>, task: Joined, value: ExpressionId,
        reports: mut<Reports>): ExpressionId {
        const pair = task.pair;
        const inputs = pair.rightFirst ? new Operands(value, task.first) : new Operands(task.first, value);
        const left = rows.expressions.at(inputs.left);
        const right = rows.expressions.at(inputs.right);
        const sound = !is<Faulty>(left.meaning) && !is<Faulty>(right.meaning);
        const overloads = sound ? operatorOverloads(context, binaryOperator(pair.data.operator), left.type, right.type) : null;
        if (overloads !== null) {
            this.results.append(inputs.left);
            this.results.append(inputs.right);
            const apply = new Apply(operatorSite(pair.request.node, pair.request.checked), overloads, this.checks);
            return apply.finish(context, rows, this.results, this.checks, reports);
        }
        const result = inputs.binary(context, rows, pair.request, pair.data, reports);
        const role = pair.data.operator;
        if (role.same(binaryLogicalAnd) || role.same(binaryLogicalOr)) {
            let arms = popRow(this.forks);
            arms.capture(context, rows, value, reports);
            move(arms).finish(context, result, reports);
        }
        return result;
    }

    // The last results, in their order.
    private last(this: mut<Spine>, count: uint32): IdList<TypedExpression> {
        const rest = this.results.count() - count;
        let taken = new IdList<TypedExpression>();
        for (let position: uint32 = 0; position < count; position += 1) taken.append(this.results.at(rest + position));
        this.results.truncate(rest);
        return move(taken);
    }

    private finish(this: mut<Spine>, context: mut<Context>, rows: mut<TypedRows>, task: Require | Prefix | Joined | Weave | Alternatives | Apply | SelectField | Subscript,
        reports: mut<Reports>): ExpressionId {
        if (is<Apply>(task)) {
            const result = task.finish(context, rows, this.results, this.checks, reports);
            if (is<CheckedCall>(task.target)) this.checks = task.priorChecks;
            return result;
        }
        if (is<Weave>(task)) {
            const parts = this.last(task.count);
            const text = woven(context, rows, task.node, parts, reports);
            return text === null ? faulty(context, rows, task.node) : text;
        }
        const value = this.results.pop();
        if (is<Require>(task)) {
            const row = rows.expressions.at(value);
            if (is<Faulty>(row.meaning)) return value;
            const type = row.type;
            const id = rows.expression(task.node, type, new Required(task.operation, task.first, value));
            recall(context, rows, task.node, id);
            return id;
        }
        if (is<Subscript>(task)) {
            const element = task.select(context, rows, this.results.pop(), value, reports);
            if (element === null) return faulty(context, rows, task.node);
            const refined = refine(context, rows, element);
            return noteFunction(context, rows, refined);
        }
        if (is<SelectField>(task)) {
            const field = task.select(context, rows, value, reports);
            if (field === null) return faulty(context, rows, task.node);
            const refined = refine(context, rows, field);
            return noteFunction(context, rows, refined);
        }
        if (is<Prefix>(task)) return task.request.unary(context, rows, task.unary, value, reports);
        if (is<Joined>(task)) {
            return this.joined(context, rows, task, value, reports);
        }
        let arms = popRow(this.forks);
        arms.capture(context, rows, value, reports);
        const operands = new Operands(this.results.pop(), value);
        const result = operands.choice(context, rows, task.request, this.results.pop(), reports);
        move(arms).finish(context, result, reports);
        return result;
    }

    // What the completed operation means for control. An operand that never returns ends the path.
    private reach(this: mut<Spine>, context: mut<Context>, rows: mut<TypedRows>, before: uint32, result: ExpressionId,
        reports: mut<Reports>): void {
        let fails = false;
        const value: TypedExpression = rows.expressions.at(result);
        let suspends = false;
        for (let i = before; i < rows.expressions.count(); i += 1) {
            const meaning = rows.expressions.at(new Id<TypedExpression>(i)).meaning;
            if (canFail(context, meaning)) fails = true;
            if (is<Awaiting>(meaning)) suspends = true;
            if (!is<DirectCall>(meaning)) continue;
            const site = context.bindings.syntax().span(value.node);
            const mark = context.flow.facts.mark();
            if (performed(context, rows, meaning, site, reports)) this.failing = true;
            if (meaning.target.header.external !== null) bound(context, rows, new Id<TypedExpression>(i), mark, reports);
        }
        if (fails && context.exits.active) {
            const site = context.bindings.syntax().span(value.node);
            this.failing = true;
            fail(context, site, reports);
            if (suspends) go(context, routeClosed, site, reports);
        }
        if (is<Faulty>(value.meaning)) return;
        const choice = context.choices.find(value.node);
        const ends = choice === null ? context.headers.types().kind(value.type).same(kindNever) : context.choices.ends(choice);
        if (ends) context.exits.active = false;
    }

    run(this: mut<Spine>, context: mut<Context>, rows: mut<TypedRows>, start: Request | OperatorUse,
        reports: mut<Reports>): ExpressionId | null {
        if (is<Request>(start)) this.push(start);
        else this.declared(start);
        while (rowCount(this.pending) !== 0) {
            const task = popRow(this.pending);
            if (is<Request>(task)) this.visit(context, rows, task, reports);
            else if (is<Ready>(task)) this.results.append(task.id);
            else if (is<FirstElement>(task)) this.alike(context, rows, task, reports);
            else if (is<Selector>(task)) this.select(context, rows, task);
            else if (is<Method>(task)) this.method(context, rows, task, reports);
            else if (is<Through>(task)) this.through(context, rows, task, reports);
            else if (is<Pair>(task)) this.next(context, rows, task, reports);
            else if (is<Then>(task)) {
                const test = this.results.at(this.results.count() - 1);
                let arms = new Arms(context, rows, test, reports);
                arms.enter(context, true);
                appendRow(this.forks, move(arms));
                this.push(new Otherwise(task.no));
                this.push(task.yes);
            } else if (is<Otherwise>(task)) {
                let arms = popRow(this.forks);
                arms.capture(context, rows, this.results.at(this.results.count() - 1), reports);
                arms.enter(context, false);
                appendRow(this.forks, move(arms));
                this.push(task.arm);
            }
            else if (is<LiteralInput>(task)) {
                if (!reports.admitWork(chargeExpression, 1, context.bindings.syntax().span(task.node))) return null;
                const fitted = task.fit(context, rows, reports);
                this.results.append(fitted === null ? faulty(context, rows, task.node) : fitted);
            } else {
                const before = rows.expressions.count();
                const result = this.finish(context, rows, task, reports);
                this.reach(context, rows, before, result, reports);
                const meaning = rows.expressions.at(result).meaning;
                if (result.position >= before && is<Calculation>(meaning) && meaning.operation.policy.same(modeChecked)) this.checks += 1;
                if (result.position >= before && is<UnaryCalculation>(meaning) && meaning.operation.policy.same(modeChecked)) this.checks += 1;
                if (result.position >= before && is<Conversion>(meaning) && meaning.operation.policy.same(modeChecked)) this.checks += 1;
                this.results.append(result);
            }
            if (reports.stopped()) return null;
        }
        if (this.results.count() !== 1) throw new Error("Expression did not produce one typed result");
        const result = this.results.pop();
        if (this.failing) rows.fail(result);
        return result;
    }
}

export function checkExpression(context: mut<Context>, rows: mut<TypedRows>, request: Request,
    reports: mut<Reports>): ExpressionId | null {
    let spine = new Spine(null);
    return spine.run(context, rows, request, reports);
}

// The initializer of `using` is the one place where a lock can be taken.
export function checkLock(context: mut<Context>, rows: mut<TypedRows>, source: NodeId, reports: mut<Reports>): ExpressionId | null {
    let spine = new Spine(ungroup(context.bindings.syntax(), source));
    return spine.run(context, rows, new Request(source, null, false,false), reports);
}

// The operands were checked before, except for a written number.
export function checkOperator(context: mut<Context>, rows: mut<TypedRows>, use: OperatorUse, reports: mut<Reports>): ExpressionId | null {
    let spine = new Spine(null);
    return spine.run(context, rows, use, reports);
}
