import { TypeApplication } from "../../syntax/nodes/type-syntax.js";
import { Specialization } from "../../signatures/headers/specialize.js";
import { CallableHeader } from "../../signatures/types/publication.js";
import { Selected } from "../rows/targets.js";
import { numericChoices } from "../../types/formation/scalar-choices.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { issueKIND01, issueLOCAL03 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import { hasParts } from "../../names/declarations/destructuring.js";
import { Family, BinderValue, LocalValue, ParameterValue, QuotedValue } from "../../names/declarations/symbol.js";
import { staticKind, kindVoid } from "../../types/domains/domains.js";
import type { Reports } from "../../diagnostics/reports.js";
import { is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { ModuleConstant } from "../../syntax/nodes/declaration.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import { localConst } from "../../syntax/tokens/operation-roles.js";
import { Local } from "../../syntax/nodes/statement.js";
import {
    ownedPassing,
    type TypeId,
    type TypeRow,
    StaticCalculation,
    StaticValue,
    SelectedCall,
} from "../../types/rows/type-rows.js";
import { declare } from "../statements/assignment.js";
import { BodyEnd, BodyResult, TypedBody, TypedRows } from "../rows/body.js";
import { settled } from "../closures/callables.js";
import { quoteInitializer, refuseMade } from "../expressions/computed.js";
import type { Context } from "../context/context.js";
import { DirectCall, type TypedExpression, type ExpressionId, Faulty } from "../rows/expressions.js";
import { Destination } from "../places/findings.js";
import { held } from "../inference/interfaces.js";
import { Request } from "../choices/operands.js";
import { type Divided, Given, record } from "../patterns/bindings.js";
import type { Unresolved } from "../rows/returned.js";
import { checkExpression, selectPath } from "../expressions/spine.js";
import { checkedTerm, demand, resolvedType } from "../inputs/static.js";
import { Declaration, Return, type TypedStatement, type StatementId } from "../rows/statements.js";
import { Grant } from "../places/transfers.js";

// Check a predicate in the declaration's ordinary call context.
export function predicateTerm(
    context: mut<Context>,
    node: NodeId,
    expected: TypeId,
    reports: mut<Reports>,
): TypeId | null {
    const before = reports.findingCount();
    let rows = new TypedRows();
    const result = checkExpression(context, rows, new Request(node, expected, false), reports);
    if (result === null || reports.findingCount() !== before || reports.stopped()) {
        return null;
    }
    const syntax = context.bindings.syntax();
    const call = rows.expressions.at(result).meaning;
    if (
        !is<DirectCall>(call) ||
        call.quotes !== null ||
        !context.headers.types().resultType(call.target.header.signature).same(expected)
    ) {
        reports.report(Finding.plain(issueKIND01, syntax.span(node), null));
        return null;
    }
    const signature = call.target.header.signature;
    for (let i: uint32 = 0; i < call.count; i += 1) {
        if (!context.headers.types().input(signature, i).access.read()) {
            reports.report(
                Finding.plain(
                    issueKIND01,
                    syntax.span(node),
                    syntax.span(context.bindings.nameNode(call.target.declaration)),
                ),
            );
            return null;
        }
    }
    const term = checkedTerm(context, rows, result);
    if (term === null || !is<StaticCalculation>(context.headers.types().at(term).shape)) {
        reports.report(Finding.plain(issueKIND01, context.bindings.syntax().span(node), null));
        return null;
    }
    return term;
}

// Bind only the checked tree. There is no value or storage for a quotation.
export function declareQuote(
    context: mut<Context>,
    rows: mut<TypedRows>,
    node: NodeId,
    reports: mut<Reports>,
): boolean {
    const id = quoteInitializer(context, rows, node, reports);
    if (id === null) {
        return false;
    }
    let types = context.headers.editTypes();
    types.quoted.bind(node, id);
    return true;
}

// Returning from a declaration, an arrow or a constant initializer requires the same transfer.
export class Result {
    readonly output: BodyResult;
    readonly annotation: NodeId;

    constructor(output: BodyResult, annotation: NodeId) {
        this.output = output;
        this.annotation = annotation;
    }

    take(context: mut<Context>, rows: mut<TypedRows>, source: NodeId, id: ExpressionId, reports: mut<Reports>): Return {
        const grant = Grant.binding(this.output.access, this.output.type);
        const place = grant.source(rows, id);
        const input = held(context, rows, grant, place, reports);
        const value = rows.expressions.at(input);
        const destination = Destination.value(this.output.type, this.annotation);
        // Only storage of exactly this type can be changed as this type.
        const possible =
            !grant.mode.mutable() ||
            (!is<Faulty>(value.meaning) && destination.fits(context, rows, source, value, reports));
        if (
            possible &&
            grant.accepts(context, rows, input, reports) &&
            (grant.mode.mutable() || destination.fits(context, rows, source, value, reports))
        ) {
            settled(context, rows, input, reports);
        }
        return new Return(input);
    }
}

export function expressionBody(rows: mut<TypedRows>, source: NodeId, exit: StatementId): StatementId {
    return ending(rows, source, new IdList<TypedStatement>(), exit);
}

function ending(
    rows: mut<TypedRows>,
    source: NodeId,
    before: owned<IdList<TypedStatement>>,
    exit: StatementId,
): StatementId {
    let children = move(before);
    children.append(exit);
    const group = rows.sequence(children);
    return rows.statement(source, group);
}

export function initializer(
    context: mut<Context>,
    node: NodeId,
    data: ModuleConstant,
    reports: mut<Reports>,
): TypedBody | Unresolved | null {
    const body = initial(context, node, data, reports);
    const open = context.trials.unresolved(reports);
    if (open !== null || body === null) {
        return open;
    }
    return !context.bindings.makes() || refuseMade(context.bindings.syntax(), body.rows, 0, reports)
        ? move(body)
        : null;
}

function initial(context: mut<Context>, node: NodeId, data: ModuleConstant, reports: mut<Reports>): TypedBody | null {
    const before = reports.findingCount();
    const source = data.value.of(node);
    const annotation = data.annotation === null ? null : data.annotation.of(node);
    const expected = annotation === null ? null : context.headers.typeAt(annotation);
    let rows = new TypedRows();
    const pattern = data.name.of(node);
    if (hasParts(context.bindings.syntax(), pattern)) {
        const parts = record(context, rows, new Given(pattern, source, annotation, expected), reports);
        return parts === null || rows.faulty() || reports.stopped() || reports.findingCount() !== before
            ? null
            : divided(move(rows), pattern, parts);
    }
    const id = checkExpression(context, rows, new Request(source, expected, false), reports);
    if (id === null || rows.faulty()) {
        return null;
    }
    const path = context.selection;
    const selected = path === null ? id : selectPath(context, rows, path, id, reports);
    if (selected === null) {
        return null;
    }
    const type = context.selection === null && expected !== null ? expected : rows.expressions.at(selected).type;
    if (context.headers.types().kind(type).same(kindVoid)) {
        const syntax = context.bindings.syntax();
        const site = context.bindings.nameNode(context.declaration);
        reports.report(Finding.plain(issueLOCAL03, syntax.span(source), syntax.span(site)));
        return null;
    }
    const output = new BodyResult(type, ownedPassing, false);
    const result = new Result(output, annotation ?? node).take(context, rows, source, selected, reports);
    if (reports.stopped() || reports.findingCount() !== before) {
        return null;
    }
    const exit = rows.statement(source, result);
    const root = expressionBody(rows, source, exit);
    return new TypedBody(move(rows), root, output, null, new BodyEnd(false, null, null));
}

// The value of a pattern of a module has a field for each new name.
function divided(rows: owned<TypedRows>, node: NodeId, parts: Divided): TypedBody {
    const output = new BodyResult(rows.expressions.at(parts.value).type, ownedPassing, false);
    let children = new IdList<TypedStatement>();
    children.append(rows.statement(node, parts.group));
    children.append(rows.statement(node, new Return(parts.value)));
    const group = rows.sequence(children);
    const root = rows.statement(node, group);
    return new TypedBody(move(rows), root, output, null, new BodyEnd(false, null, null));
}

// An immutable local or a request of a function, by itself. Only a scalar that running code cannot change is an answer.
export function question(
    context: mut<Context>,
    node: NodeId,
    check: TypeId | null,
    reports: mut<Reports>,
): TypedBody | Unresolved | null {
    const body = answer(context, node, check, reports);
    return context.trials.unresolved(reports) ?? move(body);
}

// A constant of the function that has no static term is declared in the question itself, after the constants that it reads. False
// if one has no value, or one that running code decides.
function around(
    context: mut<Context>,
    rows: mut<TypedRows>,
    source: NodeId,
    before: mut<IdList<TypedStatement>>,
    reports: mut<Reports>,
): boolean {
    const end = context.bindings.syntax().subtreeEnd(source);
    for (let i = source.position; i < end; i += 1) {
        const node = new Id<Node>(i);
        const value = context.bindings.reads(node) ? context.bindings.value(node) : null;
        if (is<ParameterValue | QuotedValue>(value) || (is<BinderValue>(value) && context.application === null)) {
            return false;
        }
        if (!is<LocalValue>(value)) {
            continue;
        }
        const site = value.site;
        if (
            context.bindings.quotedConstant(site) ||
            rows.locals.settled(site) ||
            context.headers.learned(site) !== null
        ) {
            continue;
        }
        const data = context.bindings.syntax().production(site);
        if (!is<Local>(data) || !data.role.same(localConst)) {
            return false;
        }
        // One of an arrow in the expression is declared there.
        if (context.bindings.syntax().subtreeEnd(site) > source.position) {
            continue;
        }
        if (!around(context, rows, data.value.of(site), before, reports)) {
            return false;
        }
        const made = declare(context, rows, site, data, reports);
        if (!is<Declaration>(made) || made.initializer === null) {
            return false;
        }
        if (context.headers.types().open(rows.locals.at(made.local).type)) {
            return false;
        }
        before.append(rows.statement(site, made));
    }
    return true;
}

// A closed signature calculation already selected a declaration. Its
// environment holds that declaration's arguments, independent of the caller.
function selectedInput(
    context: mut<Context>,
    rows: mut<TypedRows>,
    node: NodeId,
    reports: mut<Reports>,
): ExpressionId | null {
    const scope = context.application;
    if (scope === null) {
        return null;
    }
    const header = context.headers.at(scope.owner);
    if (!is<CallableHeader>(header)) {
        return null;
    }
    const at = context.bindings.syntax().span(node);
    const applied = new Specialization(null, scope, null).signature(
        context.bindings,
        context.headers,
        header,
        at,
        reports,
    );
    if (applied === null) {
        return null;
    }
    const selected = new Selected(scope.owner, null, scope.actuals, applied, null);
    const call = rows.call(selected, null, new IdList<TypedExpression>(), null, false);
    return rows.expression(node, context.headers.types().resultType(applied.signature), move(call));
}

// An application has already selected the overload. Only its actual
// arguments and the values of its operands change under substitution.
function checkedCall(
    context: mut<Context>,
    rows: mut<TypedRows>,
    node: NodeId,
    term: TypeId,
    reports: mut<Reports>,
): ExpressionId | null {
    const shape = context.headers.types().at(term).shape;
    if (!is<StaticCalculation>(shape)) {
        return null;
    }
    const operation = shape.operation;
    if (!is<SelectedCall>(operation)) {
        return null;
    }
    const header = context.headers.at(operation.target);
    if (!is<CallableHeader>(header)) {
        return null;
    }
    let actuals = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < operation.actuals.count; i += 1) {
        actuals.append(context.headers.types().argument(operation.actuals, i));
    }
    const scope = context.headers.editTypes().environment(operation.target, actuals, operation.self);
    const syntax = context.bindings.syntax();
    const applied = new Specialization(null, scope, null).signature(
        context.bindings,
        context.headers,
        header,
        syntax.span(node),
        reports,
    );
    if (applied === null) {
        return null;
    }
    let inputs = new IdList<TypedExpression>();
    for (let i: uint32 = 0; i < shape.operands.count; i += 1) {
        const operand = context.headers.types().argument(shape.operands, i);
        const value = context.headers.types().calculations.answer(operand) ?? operand;
        const type = context.headers.types().staticDomain(value);
        const site = type === null ? syntax.child(node, i + 2) : node;
        if (type === null) {
            const family = context.bindings.pointed(site) ? context.bindings.value(site) : null;
            if (!is<Family>(family) || !context.bindings.isAst(family)) {
                return null;
            }
            const signature = context.headers.at(family.first);
            if (!is<CallableHeader>(signature)) {
                return null;
            }
            let subjects = new IdList<TypeRow>();
            subjects.append(value);
            const query = context.headers.editTypes().environment(family.first, subjects, null);
            const completed = new Specialization(null, query, null).signature(
                context.bindings,
                context.headers,
                signature,
                syntax.span(site),
                reports,
            );
            if (completed === null) {
                return null;
            }
            const operation = new Selected(family.first, null, query.actuals, completed, null);
            const description = rows.call(operation, null, new IdList<TypedExpression>(), null, false);
            inputs.append(
                rows.expression(site, context.headers.types().resultType(completed.signature), move(description)),
            );
        } else {
            if (!is<StaticValue>(context.headers.types().at(value).shape)) {
                return null;
            }
            inputs.append(rows.expression(site, type, context.headers.types().staticValue(value)));
        }
    }
    const target = new Selected(operation.target, operation.self, operation.actuals, applied, null);
    const call = rows.call(target, null, inputs, null, false);
    return rows.expression(node, shape.domain, move(call));
}

function answer(context: mut<Context>, node: NodeId, check: TypeId | null, reports: mut<Reports>): TypedBody | null {
    const start = reports.findingCount();
    const data = context.bindings.syntax().production(node);
    const source = is<Local>(data) ? data.value.of(node) : node;
    const annotation = !is<Local>(data) || data.annotation === null ? null : data.annotation.of(node);
    const expected = annotation === null ? null : resolvedType(context, annotation, reports);
    if (annotation !== null && expected === null) {
        return null;
    }
    let rows = new TypedRows();
    let before = new IdList<TypedStatement>();
    if (check === null && !around(context, rows, source, before, reports)) {
        return null;
    }
    const request = new Request(source, expected, false);
    const application = is<TypeApplication>(data);
    const id =
        check !== null
            ? checkedCall(context, rows, source, check, reports)
            : application && context.application !== null
              ? selectedInput(context, rows, source, reports)
              : checkExpression(context, rows, request, reports);
    if (id === null || rows.faulty()) {
        return null;
    }
    if (application && context.application === null && start === reports.findingCount()) {
        const term = checkedTerm(context, rows, id);
        if (term !== null && context.headers.types().open(term)) {
            context.headers.editTypes().calculations.locate(term, source);
            context.headers.learn(source, term);
            // A signature can ask for this expression before its body is
            // checked. The template still needs each closed answer.
            demand(context, source, term, null);
            return null;
        }
    }
    const type = expected ?? rows.expressions.at(id).type;
    const types = context.headers.types();
    if (
        types.open(type) ||
        (numericChoices(types, context.declared(type), false) === null && !staticKind(types.kind(type)))
    ) {
        return null;
    }
    const output = new BodyResult(type, ownedPassing, false);
    const result = new Result(output, annotation ?? node).take(context, rows, source, id, reports);
    if (reports.stopped() || reports.findingCount() !== start || rows.faulty()) {
        return null;
    }
    const exit = rows.statement(source, result);
    const root = ending(rows, source, move(before), exit);
    return new TypedBody(move(rows), root, output, null, new BodyEnd(false, null, null));
}
