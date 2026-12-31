import { namedQuote } from "../calls/quoting.js";
import { domainUInt32 } from "../../names/declarations/standard.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import {
    issueCONST03,
    issueLINK07,
    issueAST05,
    issueBODY05,
    issueCODE01,
    issueLOCAL01,
} from "../../diagnostics/codes.js";
import { Advice } from "../../diagnostics/detail.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { CoreDeclaration } from "../../names/declarations/core.js";
import {
    BinderValue,
    ClassValue,
    ConstantValue,
    Family,
    LocalValue,
    NamespaceValue,
    NativeValue,
    QuotedValue,
} from "../../names/declarations/symbol.js";
import { SlashLiteral } from "../../syntax/nodes/pattern.js";
import { Span } from "../../source/span.js";
import { slashPayload } from "../../signatures/descriptions/slash.js";
import { Error, is, move, type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { type Binary, type Unary } from "../../syntax/nodes/expression.js";
import { falseLiteral, Literal, literalThis, nullLiteral, trueLiteral } from "../../syntax/tokens/leaves.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import {
    binaryLogicalAnd,
    binaryLogicalOr,
    binaryStrictEqual,
    binaryStrictNotEqual,
    unaryAwait,
    unaryGroupedExpression,
    unaryLogicalNot,
} from "../../syntax/tokens/operation-roles.js";
import { opAdd } from "../../syntax/tokens/operators.js";
import { TextLiteral } from "../../syntax/nodes/production.js";
import {
    kindChar,
    Kind,
    kindAbsence,
    kindBoolean,
    kindFloat64,
    kindInt32,
    kindString,
    kindUnion,
    kindVoid,
} from "../../types/domains/domains.js";
import { OpenNumber, OpenOperation, type SelectedOperation } from "../../types/builtins/open-numbers.js";
import { relationEqual, relationNotEqual } from "../../types/domains/operators.js";
import { Scalar, truth } from "../../types/domains/value.js";
import type { TypedRows } from "../rows/body.js";
import { receiver } from "../inputs/construction.js";
import { absenceTest } from "../values/patterns.js";
import { ChoiceSite, condition, equality } from "./conditions.js";
import { type Context, type Expectation } from "../context/context.js";
import {
    Calculation,
    Choice,
    Comparison,
    type ExpressionId,
    Faulty,
    FunctionReference,
    ModuleRead,
    Negation,
    OpenCalculation,
    Present,
    QuotedRead,
    Read,
    Required,
    ShortCircuit,
    StaticRead,
    type TypedExpression,
    UnaryCalculation,
    Undecided,
} from "../rows/expressions.js";
import { faulty, invalidOperand, term } from "../places/findings.js";
import { join, joins, sound } from "../branches/joining.js";
import { fitNumber, Unfit } from "../values/literals.js";
import { refusedValue } from "../calls/externals.js";
import { AwaitSite } from "../resources/suspension.js";
import { Selected } from "../rows/targets.js";
import { noArguments, StaticValue, type TypeRow } from "../../types/rows/type-rows.js";
import { associated, decisive } from "../inputs/static.js";
import { CallableHeader, ClassHeader, ConstantHeader } from "../../signatures/types/publication.js";
import { typeParameterCount } from "../../names/bindings/inputs.js";
import {
    arithmetic,
    ArithmeticRequest,
    binaryOperator,
    canFail,
    orderedRelation,
    shiftInRange,
    unaryOperator,
} from "../values/operators.js";

const onlyCalled = "A function with an ast parameter can only be called. Each call gives it another body.";
const calledOnly = "`code` is not a value. It can only be called.";

export class NumericResult implements ImplicitlyCopyable {
    private readonly node: NodeId;
    private readonly operation: SelectedOperation;
    private readonly left: ExpressionId;
    private readonly right: ExpressionId | null;
    private readonly fails: boolean;

    constructor(
        node: NodeId,
        operation: SelectedOperation,
        left: ExpressionId,
        right: ExpressionId | null,
        fails: boolean,
    ) {
        this.node = node;
        this.operation = operation;
        this.left = left;
        this.right = right;
        this.fails = fails;
    }

    record(context: Context, rows: mut<TypedRows>, reports: mut<Reports>): ExpressionId {
        const operation = this.operation;
        const node = this.node;
        const left = this.left;
        const right = this.right;
        const fails = this.fails;
        if (is<OpenOperation>(operation)) {
            return rows.expression(node, operation.type, new OpenCalculation(operation, left, right, fails));
        }
        const result = context.headers.types().existingPrimitive(new Kind(operation.domain));
        const meaning: UnaryCalculation | Calculation =
            right === null ? new UnaryCalculation(operation, left) : new Calculation(operation, left, right, fails);
        const computed = rows.expression(node, result, move(meaning));
        const overflow = rows.known.overflow(computed);
        if (overflow !== null) {
            const advice = new Advice(
                issueCONST03,
                overflow.domain.name(),
                null,
                "The integer result does not fit the selected type.",
            );
            reports.report(Finding.advised(advice, context.bindings.syntax().span(node), null));
        }
        return computed;
    }
}

export class Request implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly expected: Expectation;
    // An argument whose parameter is not known yet.
    readonly waits: boolean;
    changing: boolean;

    constructor(node: NodeId, expected: Expectation, waits: boolean) {
        this.node = node;
        this.expected = expected;
        this.waits = waits;
        this.changing = false;
    }

    static destination(node: NodeId): Request {
        let place = new Request(node, null, false);
        place.changing = true;
        return place;
    }

    // Change reaches the base of a projection. It never reaches its key.
    receiver(node: NodeId): Request {
        return this.changing ? Request.destination(node) : this.child(node, null);
    }

    child(node: NodeId, expected: Expectation): Request {
        return new Request(node, expected, false);
    }

    // Something whose value becomes the value of this expression.
    arm(node: NodeId, expected: Expectation): Request {
        return new Request(node, expected, this.waits && expected === null);
    }

    number(context: Context, rows: mut<TypedRows>, reports: mut<Reports>, conversion: boolean): ExpressionId {
        const types = context.headers.types();
        const expected = this.expected;
        const target =
            expected !== null && (context.finite(expected, true) || types.kind(expected).same(kindUnion))
                ? expected
                : null;
        const syntax = context.bindings.syntax();
        const scalar = fitNumber(context, this.node, target, reports, conversion);
        if (is<Unfit>(scalar)) {
            const member = scalar.member;
            const place =
                member !== null
                    ? types.existingPrimitive(new Kind(member))
                    : (target ?? types.existingPrimitive(scalar.spelling === "Float" ? kindFloat64 : kindInt32));
            reports.report(
                Finding.difference(scalar.code, syntax.span(this.node), null, term(context, place), scalar.spelling),
            );
        }
        if (is<OpenNumber>(scalar)) {
            return rows.expression(this.node, scalar.type, scalar);
        }
        if (!is<Scalar>(scalar)) {
            return faulty(context, rows, this.node);
        }
        return rows.expression(this.node, types.existingPrimitive(scalar.kind), scalar);
    }

    leaf(context: mut<Context>, rows: mut<TypedRows>, reports: mut<Reports>): ExpressionId {
        const data = context.bindings.syntax().production(this.node);
        if (is<SlashLiteral>(data)) {
            return this.slash(context, rows, data, reports);
        }
        const types = context.headers.types();
        if (is<TextLiteral>(data)) {
            return rows.expression(this.node, types.existingPrimitive(kindString), data.text);
        }
        if (is<Literal>(data) && (data.same(trueLiteral) || data.same(falseLiteral))) {
            return rows.expression(this.node, types.existingPrimitive(kindBoolean), truth(data.same(trueLiteral)));
        }
        if (is<Literal>(data) && data.same(nullLiteral)) {
            return rows.expression(this.node, types.existingPrimitive(kindAbsence), Scalar.absent());
        }
        if (is<Literal>(data) && data.same(literalThis)) {
            const self = receiver(context, rows, this.node, reports);
            return self === null ? faulty(context, rows, this.node) : self;
        }
        return this.name(context, rows, reports);
    }

    private slash(context: Context, rows: mut<TypedRows>, data: SlashLiteral, reports: mut<Reports>): ExpressionId {
        const binding = context.bindings.slash(this.node);
        if (binding === null) {
            const site = context.bindings.syntax().span(this.node);
            const span = new Span(site.key(), site.start(), site.start() + 1);
            reports.report(
                Finding.unavailable(
                    issueLINK07,
                    span,
                    "/",
                    'Set "slash": { "module": "common:pattern", "export": "literal" }.',
                ),
            );
            return faulty(context, rows, this.node);
        }
        const header = context.headers.at(binding.declaration);
        if (!is<CallableHeader>(header)) {
            return faulty(context, rows, this.node);
        }
        const types = context.headers.types();
        const payload = slashPayload(types, header.bodyResult);
        if (payload === null) {
            return faulty(context, rows, this.node);
        }
        const type = types.existingPrimitive(kindString);
        const first = rows.expressions.count();
        let args = new IdList<TypedExpression>();
        args.append(rows.expression(this.node, type, data.text));
        args.append(rows.expression(this.node, type, data.flags));
        const target = new Selected(binding.declaration, null, noArguments, header, null);
        const call = rows.call(target, null, args, null, false);
        const operand = rows.expression(this.node, header.bodyResult, move(call));
        return rows.expression(this.node, payload, new Required(first, operand, false));
    }

    private name(context: mut<Context>, rows: mut<TypedRows>, reports: mut<Reports>): ExpressionId {
        if (!context.bindings.named(this.node)) {
            throw new Error("Expected a name");
        }
        const types = context.headers.types();
        const syntax = context.bindings.syntax();
        const value = context.bindings.requireValue(this.node, reports);
        if (value === null) {
            return faulty(context, rows, this.node);
        }
        if (is<CoreDeclaration>(value) && value.isCodeOperation()) {
            reports.report(Finding.hinted(issueCODE01, syntax.span(this.node), null, calledOnly));
            return faulty(context, rows, this.node);
        }
        if (is<CoreDeclaration | NamespaceValue | NativeValue>(value)) {
            reports.report(Finding.expected(issueBODY05, syntax.span(this.node), null, "Callable"));
            return faulty(context, rows, this.node);
        }
        if (is<Family>(value)) {
            return this.function(context, rows, value, reports);
        }
        const named = namedQuote(context, this.node);
        if (named !== null) {
            const quoted = context.bindings.quotedClass();
            const header = quoted === null ? null : context.headers.at(quoted);
            if (!is<ClassHeader>(header)) {
                throw new Error("Missing class of a quoted arrow");
            }
            return rows.expression(this.node, header.type, new QuotedRead(named.source, named.declaration));
        }
        if (is<ConstantValue>(value)) {
            return this.constant(context, rows, value, reports);
        }
        if (is<BinderValue>(value)) {
            const term = context.headers.typeAt(value.site);
            if (term === null) {
                throw new Error("Missing static binder");
            }
            const domain = types.staticDomain(term);
            if (domain === null) {
                reports.report(Finding.expected(issueBODY05, syntax.span(this.node), syntax.span(value.site), "Value"));
                return faulty(context, rows, this.node);
            }
            if (!types.open(term)) {
                return rows.expression(this.node, domain, types.staticValue(term));
            }
            if (context.application !== null) {
                const argument = context.headers.project(context.application, term, reports, syntax.span(this.node));
                if (argument === null || !is<StaticValue>(context.headers.types().at(argument).shape)) {
                    return faulty(context, rows, this.node);
                }
                return rows.expression(this.node, domain, context.headers.types().staticValue(argument));
            }
            return rows.expression(this.node, domain, new StaticRead(term, value.site));
        }
        if (is<ClassValue>(value)) {
            const name = syntax.span(context.bindings.nameNode(value.owner));
            reports.report(Finding.expected(issueBODY05, syntax.span(this.node), name, "Callable"));
            return faulty(context, rows, this.node);
        }
        if (is<QuotedValue>(value)) {
            return faulty(context, rows, this.node);
        }
        const local = rows.locals.resolve(value);
        if (local === null) {
            if (rows.locals.refused(value)) {
                return faulty(context, rows, this.node);
            }
            const term = context.asked && is<LocalValue>(value) ? context.headers.learned(value.site) : null;
            const known = term === null ? null : types.staticDomain(term);
            if (term !== null && known !== null) {
                return rows.expression(this.node, known, types.staticValue(term));
            }
            const related = is<LocalValue>(value) ? syntax.span(syntax.child(value.site, 0)) : null;
            reports.report(Finding.plain(issueLOCAL01, syntax.span(this.node), related));
            return faulty(context, rows, this.node);
        }
        const type = rows.locals.at(local).type;
        return rows.expression(this.node, type, new Read(local));
    }

    // Only the complete selection is a request. Its intermediate receiver
    // can be a record for which there is no scalar value to interpose.
    private constant(
        context: mut<Context>,
        rows: mut<TypedRows>,
        value: ConstantValue,
        reports: mut<Reports>,
    ): ExpressionId {
        const header = context.headers.at(value.owner);
        if (!is<ConstantHeader>(header)) {
            return faulty(context, rows, this.node);
        }
        const type = header.type;
        const term = context.headers.term(value.owner);
        if (context.bindings.associated(value.owner) !== null) {
            if (term === null) {
                return faulty(context, rows, this.node);
            }
            const definition = context.bindings.definition(value.owner);
            if (context.bindings.memberSite(this.node) === null) {
                return rows.expression(this.node, type, new StaticRead(term, definition));
            }
            const known = associated(context, this.node, term, reports);
            if (known === null) {
                return faulty(context, rows, this.node);
            }
            if (is<StaticValue>(context.headers.types().at(known).shape)) {
                return rows.expression(this.node, type, context.headers.types().staticValue(known));
            }
            return rows.expression(this.node, type, new StaticRead(known, definition));
        }
        const position = context.headers.module(value.owner);
        if (position === null) {
            throw new Error("Constant without a number");
        }
        const known = term === null ? null : context.headers.types().staticValue(term);
        if (term === null && decisive(context.headers.types(), header.type)) {
            rows.awaiting = true;
        }
        const read = new ModuleRead(position, context.bindings.nameNode(value.owner), known);
        return rows.expression(this.node, header.type, move(read));
    }

    // A declared function as a value.
    private function(context: mut<Context>, rows: mut<TypedRows>, family: Family, reports: mut<Reports>): ExpressionId {
        if (family.count() === 1 && context.headers.openResult(family.first)) {
            context.trials.need(this.node, family.first, reports);
            return faulty(context, rows, this.node);
        }
        const declared = context.headers.at(family.first);
        if (!is<CallableHeader>(declared)) {
            return faulty(context, rows, this.node);
        }
        const syntax = context.bindings.syntax();
        if (family.count() === 1 && context.bindings.quotedCount(family.first) !== 0) {
            const name = syntax.span(context.bindings.nameNode(family.first));
            reports.report(Finding.hinted(issueAST05, syntax.span(this.node), name, onlyCalled));
            return faulty(context, rows, this.node);
        }
        // Only one declaration without type parameters is a value.
        if (family.count() !== 1 || typeParameterCount(syntax, context.bindings.definition(family.first)) !== 0) {
            const name = syntax.span(context.bindings.nameNode(family.first));
            reports.report(Finding.expected(issueBODY05, syntax.span(this.node), name, "Callable"));
            return faulty(context, rows, this.node);
        }
        const header = context.headers.resultContract(declared, null, syntax.span(this.node), reports);
        if (header === null) {
            return faulty(context, rows, this.node);
        }
        const target = new Selected(family.first, null, noArguments, header, null);
        const refusal = refusedValue(context, target, syntax.span(this.node));
        if (refusal !== null) {
            reports.report(move(refusal));
            return faulty(context, rows, this.node);
        }
        return rows.expression(this.node, header.signature, new FunctionReference(target));
    }

    unary(
        context: Context,
        rows: mut<TypedRows>,
        data: Unary,
        input: ExpressionId,
        reports: mut<Reports>,
    ): ExpressionId {
        if (data.operator.same(unaryGroupedExpression)) {
            return input;
        }
        if (data.operator.same(unaryAwait)) {
            const result = new AwaitSite(this.node, data.operand.of(this.node)).take(context, rows, input, reports);
            return result === null ? faulty(context, rows, this.node) : result;
        }
        const operand: TypedExpression = rows.expressions.at(input);
        if (is<Faulty>(operand.meaning)) {
            return faulty(context, rows, this.node);
        }
        const types = context.headers.types();
        if (data.operator.same(unaryLogicalNot)) {
            if (!condition(context, operand, reports)) {
                return faulty(context, rows, this.node);
            }
            return rows.expression(this.node, types.existingPrimitive(kindBoolean), new Negation(input));
        }
        const operator = unaryOperator(data.operator);
        if (operator === null) {
            throw new Error("Expected a numeric operator");
        }
        const request = new ArithmeticRequest(this.node, operator, this.expected);
        const operation = arithmetic(context, request, operand, null, reports);
        if (operation === null) {
            return faulty(context, rows, this.node);
        }
        return new NumericResult(this.node, operation, input, null, false).record(context, rows, reports);
    }
}

export class Operands implements ImplicitlyCopyable {
    readonly left: ExpressionId;
    readonly right: ExpressionId;

    constructor(left: ExpressionId, right: ExpressionId) {
        this.left = left;
        this.right = right;
    }

    // `===` and `!==`.
    compared(
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        equal: boolean,
        reports: mut<Reports>,
    ): ExpressionId {
        const first: TypedExpression = rows.expressions.at(this.left);
        const second: TypedExpression = rows.expressions.at(this.right);
        const types = context.headers.types();
        const logical = types.existingPrimitive(kindBoolean);
        const absentLeft = is<Scalar>(first.meaning) && first.meaning.kind.same(kindAbsence);
        const absentRight = is<Scalar>(second.meaning) && second.meaning.kind.same(kindAbsence);
        if (absentLeft || absentRight) {
            const operand = absentLeft ? this.right : this.left;
            const subject = rows.expressions.at(operand);
            if (types.kind(subject.type).same(kindVoid)) {
                invalidOperand(context, subject, "Value", null, reports);
                return faulty(context, rows, node);
            }
            const test = absenceTest(context, rows, node, operand, reports);
            if (test === null) {
                return faulty(context, rows, node);
            }
            return equal ? test : rows.expression(node, logical, new Negation(test));
        }
        const subject = equality(context, first, second, reports);
        if (subject === null) {
            return faulty(context, rows, node);
        }
        const relation = equal ? relationEqual : relationNotEqual;
        if (is<Id<TypeRow>>(subject)) {
            const operation = new OpenOperation(relation, subject);
            return rows.expression(node, logical, new OpenCalculation(operation, this.left, this.right, false));
        }
        return rows.expression(node, logical, new Comparison(relation, subject, this.left, this.right));
    }

    binary(
        context: mut<Context>,
        rows: mut<TypedRows>,
        request: Request,
        data: Binary,
        reports: mut<Reports>,
    ): ExpressionId {
        const first: TypedExpression = rows.expressions.at(this.left);
        const second: TypedExpression = rows.expressions.at(this.right);
        const node = request.node;
        if (is<Faulty>(first.meaning) || is<Faulty>(second.meaning)) {
            return faulty(context, rows, node);
        }
        const types = context.headers.types();
        const logical = types.existingPrimitive(kindBoolean);
        const role = data.operator;
        if (role.same(binaryLogicalAnd) || role.same(binaryLogicalOr)) {
            const valid = condition(context, first, reports);
            if (!condition(context, second, reports) || !valid) {
                return faulty(context, rows, node);
            }
            return rows.expression(node, logical, new ShortCircuit(role.same(binaryLogicalOr), this.left, this.right));
        }
        if (role.same(binaryStrictEqual) || role.same(binaryStrictNotEqual)) {
            return this.compared(context, rows, node, role.same(binaryStrictEqual), reports);
        }
        const operator = binaryOperator(role);
        if (operator === null) {
            throw new Error("Expected a numeric operator");
        }
        if (operator.same(opAdd) && joins(context, first, second)) {
            if (!sound(context, first, second, reports)) {
                return faulty(context, rows, node);
            }
            return join(context, rows, node, this.left, this.right);
        }
        const relation = orderedRelation(operator);
        if (relation !== null && types.kind(first.type).same(kindChar) && first.type.same(second.type)) {
            return rows.expression(node, logical, new Comparison(relation, domainUInt32, this.left, this.right));
        }
        const calculation = new ArithmeticRequest(node, operator, request.expected);
        const operation = arithmetic(context, calculation, first, second, reports);
        if (operation === null) {
            return faulty(context, rows, node);
        }
        const outOfRange = shiftInRange(context, operation, rows, node, this.right);
        if (outOfRange !== null) {
            reports.report(move(outOfRange));
            return faulty(context, rows, node);
        }
        if (relation !== null) {
            if (is<OpenOperation>(operation)) {
                const open = new OpenOperation(relation, operation.type);
                return rows.expression(node, logical, new OpenCalculation(open, this.left, this.right, false));
            }
            return rows.expression(node, logical, new Comparison(relation, operation.domain, this.left, this.right));
        }
        const right = rows.known.bits(rows.expressions, this.right);
        const fails = canFail(context, operation, right);
        return new NumericResult(node, operation, this.left, this.right, fails).record(context, rows, reports);
    }

    choice(
        context: mut<Context>,
        rows: mut<TypedRows>,
        request: Request,
        test: ExpressionId,
        reports: mut<Reports>,
    ): ExpressionId {
        const node = request.node;
        const valid = condition(context, rows.expressions.at(test), reports);
        const first: TypedExpression = rows.expressions.at(this.left);
        const second: TypedExpression = rows.expressions.at(this.right);
        if (is<Present>(first.meaning) && context.headers.types().kind(second.type).same(kindVoid)) {
            invalidOperand(context, second, "Value", null, reports);
            return faulty(context, rows, node);
        }
        const joined = new ChoiceSite(node, request.expected, request.waits).join(
            context,
            rows,
            this.left,
            this.right,
            reports,
        );
        if (!valid || joined === null) {
            return faulty(context, rows, node);
        }
        const type = joined.type;
        const result =
            type === null
                ? rows.expression(node, first.type, new Undecided(test, joined.yes, joined.no))
                : rows.expression(node, type, new Choice(test, joined.yes, joined.no));
        if (rows.changes(this.left) || rows.changes(this.right)) {
            rows.change(result);
        }
        return result;
    }
}
