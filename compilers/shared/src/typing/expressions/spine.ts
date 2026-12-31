import { type StaticAtom, staticTrueArgument, staticFalseArgument } from "../../syntax/tokens/leaves.js";
import { isStaticLiteral, staticLiteral } from "../../signatures/inputs/static.js";
import { Family, TypeBinder, ConstantValue } from "../../names/declarations/symbol.js";
import { TypeApplication } from "../../syntax/nodes/type-syntax.js";
import { ModuleConstant } from "../../syntax/nodes/declaration.js";
import { numericChoices } from "../../types/formation/scalar-choices.js";
import { CoreDeclaration } from "../../names/declarations/core.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { IdList } from "../../base/identity/list.js";
import { TextLiteral, Identifier } from "../../syntax/nodes/production.js";
import { Id } from "../../base/identity/id.js";
import { ungroup } from "../../names/modules/resolution.js";
import { chargeExpression } from "../../diagnostics/dimensions.js";
import { Assignment } from "../../syntax/nodes/statement.js";
import { issueKIND03, issueNUM01, issueUNSAFE02 } from "../../diagnostics/codes.js";
import { Advice } from "../../diagnostics/detail.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { routeClosed } from "../../flow/routes.js";
import { Error, is, move, type borrow, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow } from "../../platform/list.js";
import {
    ArrayLiteral,
    RecordLiteral,
    Arrow,
    Binary,
    Call,
    Conditional,
    Construct,
    Index,
    Member,
    Template,
    Unary,
} from "../../syntax/nodes/expression.js";
import {
    binaryCoalesce,
    binaryLogicalAnd,
    binaryLogicalOr,
    unaryAwait,
    unaryGroupedExpression,
    unaryLogicalNot,
} from "../../syntax/tokens/operation-roles.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import { bits, comparison, opPower, shift } from "../../syntax/tokens/operators.js";
import { kindString, kindBoolean, kindFloat64, kindInt32, kindNever, kindUInt32, staticKind } from "../../types/domains/domains.js";
import type { CallableHeader } from "../../signatures/types/publication.js";
import { noArguments, StaticCalculation, StaticValue, SelectedCall, type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import { Subscript } from "../collections/arrays.js";
import { noteFunction } from "../closures/callables.js";
import { ArrowSite } from "../closures/captures.js";
import { coalesce, Fallback } from "../choices/coalesce.js";
import { Invocation, OperatorUse } from "../calls/calls.js";
import type { Context, Expectation } from "../context/context.js";
import { canFail } from "../branches/errors.js";
import { fail, go } from "../branches/exits.js";
import { bound } from "../calls/effects.js";
import { performed, written } from "../calls/externals.js";
import {
    Awaiting,
    DirectCall,
    type ExpressionId,
    Faulty,
    StaticRead,
    Required,
    type TypedExpression,
} from "../rows/expressions.js";
import { required } from "./computed.js";
import { faulty, term } from "../places/findings.js";
import { refine } from "../places/places.js";
import { fixedInput, operatorOverloads, requiredOperation } from "../inference/overloads.js";
import { Apply } from "../calls/application.js";
import {
    Alternatives,
    Arms,
    Contest,
    Elements,
    FirstElement,
    Gathered,
    Joined,
    Listed,
    Method,
    ReceiverChoice,
    Otherwise,
    Pair,
    Prefix,
    Ready,
    FirstInput,
    WrappingInput,
    Require,
    Settle,
    Then,
    Through,
    Weave,
    Selector,
    Sources,
} from "./tasks.js";
import { SelectField } from "../collections/members.js";
import { domainFloat64 } from "../../names/declarations/standard.js";
import { woven } from "../branches/joining.js";
import { LiteralInput, writtenNumber } from "../values/literals.js";
import { waitingArrow } from "../calls/waiting.js";
import { Operands, Request } from "../choices/operands.js";
import { binaryOperator, secondType } from "../values/operators.js";
import { argumentStart, associated, checkedTerm, demand, decisive, recall } from "../inputs/static.js";
import { gathered, RecordSite } from "./records.js";
import { Calls } from "./calling.js";

const rootOfInteger = "An integer has a uint32 as its exponent. For a float write 2.0 instead of 2.";

class Spine {
    private calls: Calls;
    private forks: List<Arms>;
    private records: RecordSite;

    constructor() {
        this.calls = new Calls();
        this.forks = createList<Arms>();
        this.records = new RecordSite();
    }

    private pair(this: mut<Spine>, context: Context, request: Request, data: Binary, reports: mut<Reports>): void {
        const types = context.headers.types();
        const syntax = context.bindings.syntax();
        const operator = binaryOperator(data.operator);
        const left = data.left.of(request.node);
        const right = data.right.of(request.node);
        if (data.operator.same(binaryCoalesce)) {
            this.calls.stack.push(new Pair(request, data, false, request.expected));
            this.calls.stack.push(request.child(left, request.expected));
            return;
        }
        if (operator !== null && operator.same(opPower)) {
            this.power(context, request, data, reports);
            return;
        }
        const shifted = operator !== null && shift(operator);
        const logical = data.operator.same(binaryLogicalAnd) || data.operator.same(binaryLogicalOr);
        const first = this.calls.stack.peers.inspect(syntax, left, reports);
        if (reports.stopped()) {
            return;
        }
        const second = this.calls.stack.peers.inspect(syntax, right, reports);
        if (reports.stopped()) {
            return;
        }
        const reverse = !shifted && !logical && first !== null && second === null;
        let expected: Expectation = null;
        if (
            operator !== null &&
            !comparison(operator) &&
            request.expected !== null &&
            numericChoices(types, context.declared(request.expected), false) !== null
        ) {
            expected = request.expected;
        }
        const whole = operator !== null && bits(operator) && request.expected !== null;
        if (whole) {
            expected = request.expected;
        }
        if (!shifted && first !== null && second !== null && expected === null) {
            expected = types.existingPrimitive(
                first.same(domainFloat64) || second.same(domainFloat64) ? kindFloat64 : kindInt32,
            );
        }
        // An operation on bits hands its type on. Otherwise an operand has none unless it is written in literals.
        const later = shifted
            ? types.existingPrimitive(kindUInt32)
            : whole || (reverse ? first : second) !== null
              ? expected
              : null;
        this.calls.stack.push(new Pair(request, data, reverse, later));
        this.calls.stack.push(
            request.child(reverse ? right : left, whole || (reverse ? second : first) !== null ? expected : null),
        );
    }

    // The left side decides what the exponent is. A bare number there takes the type of a float on the right.
    private power(this: mut<Spine>, context: Context, request: Request, data: Binary, reports: mut<Reports>): void {
        const syntax = context.bindings.syntax();
        const left = data.left.of(request.node);
        const right = data.right.of(request.node);
        const bare = this.calls.stack.peers.inspect(syntax, left, reports);
        const exponent = reports.stopped() ? null : this.calls.stack.peers.inspect(syntax, right, reports);
        if (reports.stopped()) {
            return;
        }
        const reverse = request.expected === null && bare !== null && exponent === null;
        this.calls.stack.push(new Pair(request, data, reverse, null));
        const count = context.headers.types().existingPrimitive(kindUInt32);
        this.calls.stack.push(request.child(reverse ? right : left, reverse ? count : request.expected));
    }

    // What the other side of `**` is, after one side is there.
    private exponent(context: Context, task: Pair, first: TypeId): Expectation {
        const types = context.headers.types();
        const set = numericChoices(types, context.declared(first), false);
        if (set === null) {
            return null;
        }
        if (task.rightFirst) {
            return set.first(false) === null ? null : first;
        }
        return secondType(context, opPower, first);
    }

    // `2 ** 0.5` begins with an integer. Whether it was refused.
    private wholeRoot(context: Context, task: Pair, first: TypeId, reports: mut<Reports>): boolean {
        const syntax = context.bindings.syntax();
        const base = writtenNumber(syntax, task.data.left.of(task.request.node));
        const exponent = writtenNumber(syntax, task.data.right.of(task.request.node));
        if (base === null || exponent === null || base.floating || !exponent.floating) {
            return false;
        }
        const wanted = secondType(context, opPower, first);
        if (wanted.same(first)) {
            return false;
        }
        const detail = new Advice(issueNUM01.diagnostic, term(context, wanted), "Float", rootOfInteger);
        reports.report(Finding.advised(detail, syntax.span(exponent.token), syntax.span(base.token)));
        return true;
    }

    private conditional(
        this: mut<Spine>,
        context: Context,
        request: Request,
        data: Conditional,
        reports: mut<Reports>,
    ): void {
        const node = request.node;
        const syntax = context.bindings.syntax();
        const yes = request.arm(data.consequent.of(node), request.expected);
        const no = request.arm(data.alternative.of(node), request.expected);
        const left = request.expected === null && this.calls.stack.peers.inspect(syntax, yes.node, reports) !== null;
        if (reports.stopped()) {
            return;
        }
        const right = request.expected === null && this.calls.stack.peers.inspect(syntax, no.node, reports) !== null;
        if (reports.stopped()) {
            return;
        }
        const reverse = left && !right;
        const other = new Otherwise(reverse ? yes : no, reverse, left !== right);
        this.calls.stack.push(new Alternatives(request, reverse));
        this.calls.stack.push(new Then(reverse ? no : yes, other));
        this.calls.stack.push(request.child(data.test.of(node), null));
    }

    // The test and the first arm are there. The other arm is still a request.
    private fallback(
        this: mut<Spine>,
        context: mut<Context>,
        rows: TypedRows,
        task: Fallback,
        reports: mut<Reports>,
    ): void {
        let arms = new Arms(context, rows, task.choice.test, reports);
        arms.enter(context, true);
        this.calls.stack.results.append(task.choice.test);
        this.calls.stack.results.append(task.choice.present);
        appendRow(this.forks, move(arms));
        this.calls.stack.push(new Alternatives(task.request, false));
        this.calls.stack.push(new Otherwise(task.choice.fallback, false, false));
    }

    private next(
        this: mut<Spine>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        task: Pair,
        reports: mut<Reports>,
    ): void {
        const first = this.calls.stack.results.pop();
        const role = task.data.operator;
        if (role.same(binaryCoalesce)) {
            const request = task.request;
            const other = request.arm(task.data.right.of(request.node), request.expected);
            const choice = coalesce(context, rows, first, other, reports);
            if (choice === null) {
                this.calls.stack.results.append(faulty(context, rows, request.node));
                return;
            }
            this.fallback(context, rows, new Fallback(choice, request), reports);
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
        if (
            declared !== null &&
            (writtenNumber(context.bindings.syntax(), other) !== null || waitingArrow(context, other) !== null)
        ) {
            this.declared(
                new OperatorUse(request.node, declared, task.rightFirst ? null : first, task.rightFirst ? first : null),
            );
            return;
        }
        let expected = task.second;
        if (operator !== null && operator.same(opPower)) {
            if (this.wholeRoot(context, task, type, reports)) {
                this.calls.stack.results.append(faulty(context, rows, request.node));
                return;
            }
            expected = this.exponent(context, task, type);
        } else if (declared !== null) {
            expected =
                this.calls.stack.peers.at(other) === null
                    ? null
                    : fixedInput(context, declared, task.rightFirst ? 0 : 1);
        } else if (
            (operator === null || !shift(operator)) &&
            context.finite(type, true) &&
            this.calls.stack.peers.at(other) !== null
        ) {
            expected = type;
        }
        this.calls.stack.push(new Joined(task, first));
        this.calls.stack.push(request.child(other, expected));
    }

    // The operands lie on the stack in source order. One that waits is not there yet.
    private declared(this: mut<Spine>, use: OperatorUse): void {
        if (use.left !== null) {
            this.calls.stack.results.append(use.left);
        }
        if (use.right !== null) {
            this.calls.stack.results.append(use.right);
        }
        this.calls.stack.push(new Apply(use.invocation(), use.overloads));
    }

    private select(this: mut<Spine>, context: Context, task: Selector): void {
        this.calls.stack.push(new Subscript(task.request.node, task.trusted));
        const types = context.headers.types();
        this.calls.stack.push(task.request.child(task.index, types.existingPrimitive(kindUInt32)));
    }

    private visit(
        this: mut<Spine>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        request: Request,
        reports: mut<Reports>,
    ): void {
        const syntax = context.bindings.syntax();
        const node = request.node;
        if (!reports.admitWork(chargeExpression, 1, syntax.span(node))) {
            return;
        }
        const data = syntax.production(node);
        const known = this.calls.typed(node);
        if (known !== null) {
            this.calls.stack.results.append(known);
        } else if (context.asked && context.bindings.checkInput(node) && context.bindings.hole(node)) {
            const base = context.headers.typeAt(node);
            if (base === null) {
                reports.report(Finding.plain(issueKIND03, syntax.span(node), null));
                this.calls.stack.results.append(faulty(context, rows, node));
                return;
            }
            this.calls.stack.results.append(rows.expression(node, base, new StaticRead(base, node)));
        } else if (context.asked && context.bindings.checkInput(node) && context.bindings.pointed(node)) {
            const family = context.bindings.value(node);
            const subject = context.headers.typeAt(node);
            const header = is<Family>(family) ? context.headers.at(family.first) : null;
            if (subject === null || !is<CallableHeader>(header)) {
                reports.report(Finding.plain(issueKIND03, syntax.span(node), null));
                this.calls.stack.results.append(faulty(context, rows, node));
                return;
            }
            // The input has TypeAst at the call. Its term identifies the subject.
            const result = context.headers.types().resultType(header.signature);
            this.calls.stack.results.append(rows.expression(node, result, new StaticRead(subject, node)));
        } else if (context.asked && context.bindings.checkInput(node) && !is<TypeApplication>(data)) {
            const source = context.bindings.sourceType(node);
            const constant = context.bindings.inputSource(node);
            let term: TypeId | null = null;
            if (is<TypeBinder>(source)) {
                term = context.headers.typeAt(source.declaration.site);
            } else if (is<ConstantValue>(constant)) {
                term = context.headers.term(constant.owner);
            } else if (isStaticLiteral(syntax, node)) {
                const bool = is<StaticAtom>(data) && (data.same(staticTrueArgument) || data.same(staticFalseArgument));
                const fallback = is<TextLiteral>(data) ? kindString : bool ? kindBoolean : kindInt32;
                const domain = request.expected ?? context.headers.types().existingPrimitive(fallback);
                term = staticLiteral(syntax, context.headers.editTypes(), node, domain, reports);
            }
            const type = term === null ? null : context.headers.types().staticDomain(term);
            if (term === null || type === null) {
                reports.report(Finding.plain(issueKIND03, syntax.span(node), null));
                this.calls.stack.results.append(faulty(context, rows, node));
            } else {
                this.calls.stack.results.append(rows.expression(node, type, new StaticRead(term, node)));
            }
        } else if (writtenNumber(syntax, node) !== null) {
            this.calls.stack.results.append(request.number(context, rows, reports, false));
        } else if (is<Binary>(data)) {
            this.pair(context, request, data, reports);
        } else if (is<Unary>(data)) {
            this.calls.stack.push(new Prefix(request, data));
            const own = data.operator.same(unaryLogicalNot) || data.operator.same(unaryAwait);
            const operand = data.operand.of(node);
            const group = data.operator.same(unaryGroupedExpression);
            this.calls.stack.push(
                group && request.changing
                    ? request.receiver(operand)
                    : group
                      ? request.arm(operand, request.expected)
                      : request.child(operand, own ? null : request.expected),
            );
        } else if (is<Conditional>(data)) {
            this.conditional(context, request, data, reports);
        } else if (is<Index>(data)) {
            this.calls.subscript(request, node, data, false);
        } else if (is<Assignment>(data)) {
            reports.report(Finding.plain(issueUNSAFE02, syntax.span(node), null));
            this.calls.stack.results.append(faulty(context, rows, node));
        } else if (is<Member>(data) && !context.bindings.pointed(node)) {
            const receiver = data.receiver.of(node);
            this.calls.stack.base = ungroup(syntax, receiver);
            if (this.calls.staticValue(context, rows, request, data, reports)) {
                return;
            }
            this.calls.stack.push(new SelectField(node, data.name.of(node), request.changing));
            this.calls.stack.push(request.receiver(receiver));
        } else if (is<Call | TypeApplication | Construct>(data)) {
            if (is<Construct>(data)) {
                sizes(context, rows, data.target.of(node), reports);
            } else if (is<TypeApplication>(data)) {
                const role = context.bindings.coreType(data.head.of(node));
                if (role !== null && role.isWhere()) {
                    this.calls.call(context, rows, request, data, reports);
                    return;
                }
                if (!context.headers.callInputs(context.bindings, node, reports)) {
                    this.calls.stack.results.append(faulty(context, rows, node));
                    return;
                }
                argumentsOf(context, rows, node, reports);
            } else if (data.typeArguments !== null) {
                argumentsOf(context, rows, data.typeArguments.of(node), reports);
            }
            this.calls.call(context, rows, request, data, reports);
        } else if (is<Template>(data)) {
            this.calls.stack.push(new Weave(node, data.parts.count));
            for (let i = data.parts.count; i > 0; i -= 1) {
                this.calls.stack.push(request.child(syntax.child(node, data.parts.first + i - 1), null));
            }
        } else if (is<ArrayLiteral>(data)) {
            this.calls.literal(context, rows, new Listed(request, data), reports);
        } else if (is<RecordLiteral>(data)) {
            this.records.visit(context, rows, this.calls.stack, new Contest(request, data), reports);
        } else if (is<Arrow>(data)) {
            this.calls.stack.results.append(
                new ArrowSite(node, node, false).check(context, rows, request.expected, reports),
            );
        } else {
            this.leaf(context, rows, request, reports);
        }
    }

    private leaf(
        this: mut<Spine>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        request: Request,
        reports: mut<Reports>,
    ): void {
        const node = request.node;
        // A compound member is an ordinary required initializer. Only a
        // complete scalar selection can serve as a static argument.
        const site = context.bindings.memberSite(node);
        if (site !== null) {
            const data = context.bindings.syntax().production(site);
            const owner = context.bindings.memberAt(site);
            if (is<ModuleConstant>(data) && owner !== null) {
                const term = context.headers.term(owner);
                const domain = term === null ? null : context.headers.types().staticDomain(term);
                if (domain !== null && !staticKind(context.headers.types().kind(domain))) {
                    this.calls.stack.push(new Require(site, rows.expressions.count(), null));
                    this.calls.stack.push(new Request(data.value.of(site), domain, false));
                    return;
                }
            }
        }
        const name = request.leaf(context, rows, reports);
        if (
            context.bindings.computedExtent(node) &&
            context.bindings.pointed(node) &&
            is<Identifier>(context.bindings.syntax().production(node))
        ) {
            const field = new SelectField(node, node, false).select(context, rows, name, reports);
            this.calls.stack.results.append(field ?? faulty(context, rows, node));
            return;
        }
        const refined = refine(context, rows, name, reports);
        this.calls.stack.results.append(noteFunction(context, rows, refined));
    }

    // Both operands are there. `value` is the one that came last.
    private joined(
        this: mut<Spine>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        task: Joined,
        value: ExpressionId,
        reports: mut<Reports>,
    ): ExpressionId {
        const pair = task.pair;
        const inputs = pair.rightFirst ? new Operands(value, task.first) : new Operands(task.first, value);
        const left = rows.expressions.at(inputs.left);
        const right = rows.expressions.at(inputs.right);
        const sound = !is<Faulty>(left.meaning) && !is<Faulty>(right.meaning);
        const operator = binaryOperator(pair.data.operator);
        const leftType = left.type;
        const rightType = right.type;
        const required = sound ? requiredOperation(context, rows, inputs.left, operator, reports) : null;
        const overloads = sound ? (required ?? operatorOverloads(context, operator, leftType, rightType)) : null;
        if (overloads !== null) {
            this.calls.stack.results.append(inputs.left);
            this.calls.stack.results.append(inputs.right);
            const use = new OperatorUse(pair.request.node, overloads, inputs.left, inputs.right);
            const apply = new Apply(use.invocation(), overloads);
            return apply.finish(context, rows, this.calls.stack.results, reports);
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

    private finish(
        this: mut<Spine>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        task: Settle | Require | Prefix | Joined | Weave | Gathered | Alternatives | Apply | SelectField | Subscript,
        reports: mut<Reports>,
    ): ExpressionId {
        if (is<Apply>(task)) {
            return task.finish(context, rows, this.calls.stack.results, reports);
        }
        if (is<Settle>(task)) {
            return this.calls.settle(context, rows, reports);
        }
        if (is<Weave>(task)) {
            const parts = this.calls.stack.last(task.count);
            const text = woven(context, rows, task.node, parts, reports);
            return text === null ? faulty(context, rows, task.node) : text;
        }
        if (is<Gathered>(task)) {
            const values = this.calls.stack.last(task.data.fields.count);
            return gathered(context, rows, task, values, reports);
        }
        const value = this.calls.stack.results.pop();
        if (is<Require>(task)) {
            if (is<Faulty>(rows.expressions.at(value).meaning)) {
                return value;
            }
            const id = required(context, rows, task, value, reports);
            recall(context, rows, task.node, id);
            if (
                rows.known.open(rows.expressions, id) &&
                decisive(context.headers.types(), rows.expressions.at(id).type)
            ) {
                rows.awaiting = true;
            }
            return id;
        }
        if (is<Subscript>(task)) {
            const element = task.select(context, rows, this.calls.stack.results.pop(), value, reports);
            if (element === null) {
                return faulty(context, rows, task.node);
            }
            const refined = refine(context, rows, element, reports);
            return noteFunction(context, rows, refined);
        }
        if (is<SelectField>(task)) {
            const field = task.select(context, rows, value, reports);
            if (field === null) {
                return faulty(context, rows, task.node);
            }
            return selectedField(context, rows, task.node, field, reports);
        }
        if (is<Prefix>(task)) {
            return task.request.unary(context, rows, task.unary, value, reports);
        }
        if (is<Joined>(task)) {
            return this.joined(context, rows, task, value, reports);
        }
        let arms = popRow(this.forks);
        arms.capture(context, rows, value, reports);
        const first = this.calls.stack.results.pop();
        const operands = task.rightFirst ? new Operands(value, first) : new Operands(first, value);
        const result = operands.choice(context, rows, task.request, this.calls.stack.results.pop(), reports);
        move(arms).finish(context, result, reports);
        return result;
    }

    // What the completed operation means for control. An operand that never returns ends the path.
    private reach(
        this: mut<Spine>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        before: uint32,
        result: ExpressionId,
        reports: mut<Reports>,
    ): void {
        let fails = false;
        const value: TypedExpression = rows.expressions.at(result);
        let suspends = false;
        for (let i = before; i < rows.expressions.count(); i += 1) {
            const meaning = rows.expressions.at(new Id<TypedExpression>(i)).meaning;
            if (canFail(context, meaning)) {
                fails = true;
            }
            if (is<Awaiting>(meaning)) {
                suspends = true;
            }
            if (!is<DirectCall>(meaning)) {
                continue;
            }
            const site = context.bindings.syntax().span(value.node);
            const mark = context.flow.facts.mark();
            if (performed(context, rows, meaning, site, reports)) {
                this.calls.stack.failing = true;
            }
            if (meaning.target.header.external !== null) {
                bound(context, rows, new Id<TypedExpression>(i), mark, reports);
            }
        }
        if (fails && context.exits.active) {
            const site = context.bindings.syntax().span(value.node);
            this.calls.stack.failing = true;
            fail(context, site, reports);
            if (suspends) {
                go(context, routeClosed, site, reports);
            }
        }
        if (is<Faulty>(value.meaning)) {
            return;
        }
        const choice = context.choices.find(value.node);
        const ends =
            choice === null ? context.headers.types().kind(value.type).same(kindNever) : context.choices.ends(choice);
        if (ends) {
            context.exits.active = false;
        }
    }

    run(
        this: mut<Spine>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        start: Request | OperatorUse | Fallback,
        reports: mut<Reports>,
    ): ExpressionId | null {
        if (is<Request>(start)) {
            this.calls.stack.push(start);
        } else if (is<Fallback>(start)) {
            this.fallback(context, rows, start, reports);
        } else {
            this.declared(start);
        }
        while (!this.calls.stack.empty()) {
            const task = this.calls.stack.next();
            if (is<Request>(task)) {
                this.visit(context, rows, task, reports);
            } else if (is<Ready>(task)) {
                this.calls.stack.results.append(task.id);
            } else if (is<FirstElement>(task)) {
                this.calls.alike(context, rows, task, reports);
            } else if (is<Elements>(task)) {
                this.calls.gather(context, rows, task, reports);
            } else if (is<Apply>(task) && task.open()) {
                this.calls.solve(context, rows, task, reports);
            } else if (is<Sources>(task)) {
                this.records.learn(context, rows, this.calls.stack, task.literal, reports);
            } else if (is<Contest>(task)) {
                this.records.judge(context, rows, this.calls.stack, task, reports);
            } else if (is<Selector | SelectField>(task) && this.calls.project(context, rows, task, reports)) {
                continue;
            } else if (is<Selector>(task)) {
                this.select(context, task);
            } else if (is<ReceiverChoice>(task)) {
                this.calls.stack.chosen(context, rows, task, reports);
            } else if (is<Method>(task)) {
                this.calls.method(context, rows, task, reports);
            } else if (is<Through>(task)) {
                this.calls.through(context, rows, task, reports);
            } else if (is<WrappingInput>(task)) {
                this.calls.wrappingInput(context, rows, task, reports);
            } else if (is<FirstInput>(task)) {
                this.calls.firstInput(context, rows, task, reports);
            } else if (is<Pair>(task)) {
                this.next(context, rows, task, reports);
            } else if (is<Then>(task)) {
                const test = this.calls.stack.results.at(this.calls.stack.results.count() - 1);
                let arms = new Arms(context, rows, test, reports);
                arms.enter(context, !task.second.yes);
                appendRow(this.forks, move(arms));
                this.calls.stack.push(task.second);
                this.calls.stack.push(task.first);
            } else if (is<Otherwise>(task)) {
                let arms = popRow(this.forks);
                const first = this.calls.stack.results.at(this.calls.stack.results.count() - 1);
                arms.capture(context, rows, first, reports);
                arms.enter(context, task.yes);
                appendRow(this.forks, move(arms));
                const type = rows.expressions.at(first).type;
                const numeric = task.peer && context.finite(type, true);
                this.calls.stack.push(numeric ? task.request.arm(task.request.node, type) : task.request);
            } else if (is<LiteralInput>(task)) {
                if (reports.admitWork(chargeExpression, 1, context.bindings.syntax().span(task.node))) {
                    const fitted = task.fit(context, rows, reports);
                    this.calls.stack.results.append(fitted === null ? faulty(context, rows, task.node) : fitted);
                }
            } else {
                const before = rows.expressions.count();
                const result = this.finish(context, rows, task, reports);
                this.reach(context, rows, before, result, reports);
                this.calls.stack.results.append(result);
            }
            if (reports.stopped()) {
                this.calls.stack.stop(context, rows, reports);
                return null;
            }
        }
        if (this.calls.stack.results.count() !== 1) {
            throw new Error("Expression did not produce one typed result");
        }
        const result = this.calls.stack.results.pop();
        if (this.calls.stack.failing) {
            rows.fail(result);
        }
        return result;
    }
}

// The operands of an operator, and what a default stands for, were checked before, except for a written number.
export function checkExpression(
    context: mut<Context>,
    rows: mut<TypedRows>,
    start: Request | OperatorUse | Fallback,
    reports: mut<Reports>,
): ExpressionId | null {
    let spine = new Spine();
    return spine.run(context, rows, start, reports);
}

function argumentsOf(context: mut<Context>, rows: mut<TypedRows>, list: NodeId, reports: mut<Reports>): void {
    const count = context.bindings.syntax().childCount(list);
    for (let i = argumentStart(context.bindings.syntax(), list); i < count; i += 1) {
        const item = context.bindings.syntax().child(list, i);
        sizes(context, rows, item, reports);
    }
}

// A size is a request, without a run-time operand of the containing expression.
export function sizes(context: mut<Context>, rows: mut<TypedRows>, target: NodeId, reports: mut<Reports>): void {
    const direct = context.bindings.computedExtent(target);
    const count: uint32 = direct ? 1 : context.headers.inputs(target);
    for (let i: uint32 = 0; i < count; i += 1) {
        const node = direct ? target : context.headers.input(target, i);
        if (!context.bindings.computedExtent(node) || context.headers.learned(node) !== null) {
            continue;
        }
        const first = rows.expressions.count();
        const request = new Request(node, null, false);
        const id = checkExpression(context, rows, request, reports);
        if (id === null || rows.faulty()) {
            return;
        }
        const type = rows.expressions.at(id).type;
        const meaning = rows.expressions.at(id).meaning;
        const term = checkedTerm(context, rows, id);
        if (term === null) {
            // Resolution owns a single finding with the path to the
            // first unavailable input, even for a compound extent.
            continue;
        }
        if (!is<Required | StaticRead>(meaning)) {
            rows.expression(node, type, new Required(first, id, false));
        }
        demand(context, node, term, false);
    }
}

// The initializer is the root of the path, so the same field checks apply as on an ordinary value.
export function selectPath(
    context: mut<Context>,
    rows: mut<TypedRows>,
    node: NodeId,
    root: ExpressionId,
    reports: mut<Reports>,
): ExpressionId | null {
    let selected = root;
    const syntax = context.bindings.syntax();
    let sites = new IdList<Node>();
    let site = node;
    while (!context.bindings.pointed(site)) {
        const part = syntax.production(site);
        if (!is<Member>(part)) {
            return null;
        }
        sites.append(site);
        site = part.receiver.of(site);
    }
    for (let i = sites.count(); i > 0; i -= 1) {
        const field = sites.at(i - 1);
        const next = new SelectField(field, context.bindings.syntax().child(field, 1), false).select(
            context,
            rows,
            selected,
            reports,
        );
        if (next === null) {
            return null;
        }
        selected = next;
    }
    return selected;
}

function selectedField(
    context: mut<Context>,
    rows: mut<TypedRows>,
    node: NodeId,
    field: ExpressionId,
    reports: mut<Reports>,
): ExpressionId {
    const site = context.bindings.memberSite(node);
    if (site !== null) {
        const member = context.bindings.memberAt(site);
        const owner = member === null ? null : context.bindings.associated(member);
        const type = rows.expressions.at(field).type;
        if (owner !== null && member !== null) {
            const receiver = context.headers.typeAt(context.bindings.definition(owner));
            const operation = new SelectedCall(member, receiver, noArguments, context.bindings.memberPath(node));
            const template = context.headers
                .editTypes()
                .computation(new StaticCalculation(operation, noArguments, type));
            const term = associated(context, node, template, reports);
            if (term === null) {
                return faulty(context, rows, node);
            }
            if (is<StaticValue>(context.headers.types().at(term).shape)) {
                return rows.expression(node, type, context.headers.types().staticValue(term));
            }
            return rows.expression(node, type, new StaticRead(term, site));
        }
    }
    const refined = refine(context, rows, field, reports);
    return noteFunction(context, rows, refined);
}

// Only the intrinsic can turn an arrow assignment into a statement in the enclosing body.
export function acknowledgedWrite(context: Context, node: NodeId): NodeId | null {
    const bindings: borrow<Bindings> = context.bindings;
    const syntax = bindings.syntax();
    const site = ungroup(syntax, node);
    const call = syntax.production(site);
    if (!is<Call>(call) || call.inputs.count !== 1) {
        return null;
    }
    const callee = ungroup(syntax, call.callee.of(site));
    if (!bindings.named(callee)) {
        return null;
    }
    const name = bindings.value(callee);
    if (!is<CoreDeclaration>(name) || !name.isUnsafeOperation()) {
        return null;
    }
    const body = written(bindings, new Invocation(site, site, call, null));
    if (body === null) {
        return null;
    }
    const data = syntax.production(body);
    return is<Assignment>(data) && is<Index>(syntax.production(ungroup(syntax, data.target.of(body)))) ? body : null;
}
