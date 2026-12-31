import { checkApplications } from "../../signatures/relations/constructor-bounds.js";
import { TypeApplication } from "../../syntax/nodes/type-syntax.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { CalculationSite, Request as CalculationRequest } from "../../types/rows/environments.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { Advice } from "../../diagnostics/detail.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { appendText, createText, finishText } from "../../platform/unicode.js";
import { appendRow, createList, popRow, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import { reduce } from "../../signatures/relations/reduction.js";
import { compatibleDomain, fit, FitSite } from "../../types/formation/static.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { issueCONST03, issueKIND03, issueLOCAL01 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { ConstantValue, LocalValue, ParameterValue } from "../../names/declarations/symbol.js";
import { Error, is, move, type mut, type uint32 } from "../../platform/core.js";
import { type StaticAtom, staticTrueArgument, staticFalseArgument } from "../../syntax/tokens/leaves.js";
import { TextLiteral } from "../../syntax/nodes/production.js";
import { isStaticLiteral, staticLiteral } from "../../signatures/inputs/static.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import { localConst } from "../../syntax/tokens/operation-roles.js";
import { Local } from "../../syntax/nodes/statement.js";
import { kindString, kindInt32, kindBoolean, kindRecord, kindUnion, staticKind } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import {
    StaticCalculation,
    StaticValue,
    ScalarForm,
    SelectedCall,
    type CalculationOp,
    type TypeId,
    type TypeRange,
    type TypeRow,
} from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import { subjectType } from "../../types/formation/bounds.js";
import {
    type ExpressionId,
    type TypedExpression,
    Calculation,
    Choice,
    Comparison,
    Joining,
    Negation,
    Projection,
    RecordSource,
    RecordValue,
    ShortCircuit,
    Conversion,
    DirectCall,
    Read,
    Required,
    StaticRead,
    UnaryCalculation,
    Transfer,
} from "../rows/expressions.js";
import type { LocalId } from "../rows/locals.js";
import type { Context } from "../context/context.js";

// Whether a value of the type can be a static argument.
function scalar(types: Types, type: TypeId): boolean {
    return staticKind(types.kind(type));
}

// Whether a constant of the type can get a value that decides something in the bodies that read it.
export function argumentStart(syntax: Syntax, list: NodeId): uint32 {
    return is<TypeApplication>(syntax.production(list)) ? 1 : 0;
}

export function decisive(types: Types, type: TypeId): boolean {
    const kind = types.kind(type);
    return kind.numeric() || kind.same(kindBoolean) || kind.same(kindUnion);
}

// The declaration has a finding, so the uses of its name have none. The written type alone can still rule out a static argument.
export function refuseLocal(context: mut<Context>, rows: mut<TypedRows>, node: NodeId): void {
    rows.locals.refuse(node);
    const data = context.bindings.syntax().production(node);
    if (!is<Local>(data) || !data.role.same(localConst)) {
        return;
    }
    const type = data.annotation === null ? null : context.headers.typeAt(data.annotation.of(node));
    if (type === null || scalar(context.headers.types(), type)) {
        context.flow.refused.insert(node.position, 0, 0);
    }
}

// A read names the checked initializer in this body. Captured facts
// have no such link. The flow state can invalidate a previous definition.
function definition(context: Context, rows: TypedRows, read: Read): ExpressionId | null {
    const local = rows.locals.at(read.local);
    if (local.mutable) {
        return null;
    }
    const fact = context.flow.staticFact(local.site);
    return fact !== null && fact.term === null ? null : rows.known.initializer(read.local);
}

// Follow a projection through the checked record construction. A spread
// maps the selected position back to the corresponding source position.
// Evaluation still executes the complete initializer in source order.
function selection(
    context: Context,
    rows: TypedRows,
    root: ExpressionId,
    operands: mut<IdList<TypedExpression>>,
): ScalarForm | null {
    let fields = new Uint32Vector(rows.expressions.count());
    let current = root;
    let path = createList<string>();
    while (true) {
        const meaning = rows.expressions.at(current).meaning;
        if (is<Projection>(meaning)) {
            const type = rows.expressions.at(meaning.base).type;
            if (!context.headers.types().kind(type).same(kindRecord)) {
                return null;
            }
            appendRow(path, context.headers.types().fieldName(type, meaning.position));
            fields.append(meaning.position);
            current = meaning.base;
        } else if (is<Read>(meaning)) {
            const value = definition(context, rows, meaning);
            if (value === null) {
                return null;
            }
            current = value;
        } else if (is<Transfer>(meaning)) {
            current = meaning.operand;
        } else if (is<Required>(meaning)) {
            current = meaning.operand;
        } else if (is<RecordValue>(meaning)) {
            const position = fields.pop();
            const value = selectedPart(rows, meaning, position, fields);
            if (value === null) {
                return null;
            }
            current = value;
            if (fields.count() === 0) {
                operands.append(current);
                let text = createText();
                while (rowCount(path) !== 0) {
                    appendText(text, ".");
                    appendText(text, popRow(path));
                }
                return new ScalarForm(finishText(text));
            }
        } else {
            return null;
        }
    }
}

function selectedPart(
    rows: TypedRows,
    record: RecordValue,
    position: uint32,
    fields: mut<Uint32Vector>,
): ExpressionId | null {
    for (let i: uint32 = 0; i < record.count; i += 1) {
        const part = rows.part(record, i);
        if (part.place !== null && part.place === position) {
            return part.value;
        }
        const spread = rows.expressions.at(part.value).meaning;
        if (is<RecordSource>(spread)) {
            for (let j: uint32 = 0; j < spread.count; j += 1) {
                const to = rows.sourceField(spread, j).place;
                if (to !== null && to === position) {
                    fields.append(j);
                    return spread.value;
                }
            }
        }
    }
    return null;
}

// The expression arena is in evaluation order. Walk just the dependencies
// of this request, remembering a shared operand once. An immutable read
// stands for its definition, never for a fresh operation at this use.
class CalculationTerms {
    private values: PairIndex;
    private pending: IdList<TypedExpression>;

    constructor() {
        this.values = new PairIndex();
        this.pending = new IdList<TypedExpression>();
    }

    private leaf(context: mut<Context>, rows: TypedRows, id: ExpressionId): TypeId | null {
        const row = rows.expressions.at(id);
        const meaning = row.meaning;
        if (is<StaticRead>(meaning)) {
            return meaning.term;
        }
        if (is<Read>(meaning)) {
            const local = rows.locals.at(meaning.local);
            if (local.mutable) {
                return null;
            }
            const fact = context.flow.staticFact(local.site);
            if (fact !== null && fact.term !== null) {
                const term = subjectType(context.headers.types().bounds.subject(fact.term));
                if (context.headers.types().staticDomain(term) !== null) {
                    return term;
                }
            }
        }
        const known = context.headers.learned(row.node);
        if (known !== null) {
            return known;
        }
        const value = rows.known.constant(rows.expressions, id);
        return value === null ? null : context.headers.editTypes().constant(value);
    }

    private inputs(
        context: Context,
        rows: TypedRows,
        id: ExpressionId,
        operands: mut<IdList<TypedExpression>>,
    ): CalculationOp | null {
        const meaning = rows.expressions.at(id).meaning;
        if (is<Calculation>(meaning)) {
            operands.append(meaning.left);
            operands.append(meaning.right);
            return meaning.operation;
        }
        if (is<Conversion>(meaning)) {
            operands.append(meaning.operand);
            return meaning.operation;
        }
        if (is<UnaryCalculation>(meaning)) {
            operands.append(meaning.operand);
            return meaning.operation;
        }
        if (is<DirectCall>(meaning)) {
            const call = meaning.target;
            for (let i: uint32 = 0; i < meaning.count; i += 1) {
                operands.append(rows.argument(meaning.first, i));
            }
            return new SelectedCall(call.declaration, call.owner, call.actuals, null);
        }
        if (is<Comparison>(meaning)) {
            operands.append(meaning.left);
            operands.append(meaning.right);
            return new ScalarForm(meaning.relation.label);
        }
        if (is<Negation>(meaning)) {
            operands.append(meaning.operand);
            return new ScalarForm("!");
        }
        if (is<ShortCircuit>(meaning)) {
            operands.append(meaning.left);
            const test = rows.known.test(rows.expressions, meaning.left);
            if (test === null || test !== meaning.decisive) {
                operands.append(meaning.right);
                return new ScalarForm(meaning.decisive ? "||" : "&&");
            }
        } else if (is<Joining>(meaning)) {
            for (let i: uint32 = 0; i < meaning.count; i += 1) {
                operands.append(rows.argument(meaning.first, i));
            }
            return new ScalarForm("join");
        } else if (is<Projection>(meaning)) {
            return selection(context, rows, id, operands);
        } else if (is<Read>(meaning)) {
            const value = definition(context, rows, meaning);
            if (value !== null) {
                operands.append(value);
            }
        } else if (is<Required>(meaning)) {
            operands.append(meaning.operand);
        } else if (is<Transfer>(meaning)) {
            operands.append(meaning.operand);
        } else if (is<Choice>(meaning)) {
            const take = rows.known.test(rows.expressions, meaning.test);
            if (take !== null) {
                operands.append(take ? meaning.yes : meaning.no);
            } else {
                operands.append(meaning.test);
                operands.append(meaning.yes);
                operands.append(meaning.no);
                return new ScalarForm("?:");
            }
        }
        return null;
    }

    run(this: mut<CalculationTerms>, context: mut<Context>, rows: TypedRows, root: ExpressionId): TypeId | null {
        this.pending.append(root);
        while (this.pending.count() !== 0) {
            const id = this.pending.pop();
            if (this.values.lookup(id.position, 0) !== null) {
                continue;
            }
            let source = new IdList<TypedExpression>();
            const op = this.inputs(context, rows, id, source);
            let argumentsList = new IdList<TypeRow>();
            let waiting = false;
            for (let i: uint32 = 0; i < source.count(); i += 1) {
                const operand = source.at(i);
                const index = this.values.lookup(operand.position, 0);
                if (index === null) {
                    this.pending.append(id);
                    for (let end = source.count(); end > i; end -= 1) {
                        this.pending.append(source.at(end - 1));
                    }
                    waiting = true;
                    break;
                }
                argumentsList.append(new Id<TypeRow>(index));
            }
            if (waiting) {
                continue;
            }
            let term: TypeId | null = null;
            if (op !== null) {
                const domain = rows.expressions.at(id).type;
                const operands = context.headers.editTypes().list(argumentsList);
                term = context.headers.editTypes().computation(new StaticCalculation(op, operands, domain));
            } else {
                term = source.count() === 0 ? this.leaf(context, rows, id) : argumentsList.at(0);
            }
            if (term === null || id.same(root)) {
                return term;
            }
            this.values.insert(id.position, 0, term.position);
        }
        return null;
    }
}

// Queue the use even when another site has already named this term.
// The evaluation driver decides whether a closed answer can be shared.
export function demand(context: mut<Context>, node: NodeId, term: TypeId, marker: NodeId | null): void {
    const application = context.application;
    const site = context.bindings.syntax().span(node);
    const declaration = context.declaration;
    let types = context.headers.editTypes();
    let argumentsList = new IdList<TypeRow>();
    if (application === null) {
        for (let i: uint32 = 0; ; i += 1) {
            const formal = types.parameterAt(declaration, i);
            if (formal === null) {
                break;
            }
            argumentsList.append(formal);
        }
    }
    const environment = application ?? types.environment(declaration, argumentsList, null);
    types.calculations.request(
        new CalculationRequest(term, environment, new CalculationSite(marker ?? node, site), marker !== null, null),
    );
}

// Both argument and expression reads use the projected identity.
export function associated(context: mut<Context>, node: NodeId, term: TypeId, reports: mut<Reports>): TypeId | null {
    const environment = context.application;
    const site = context.bindings.memberSite(node) ?? node;
    context.headers.editTypes().calculations.locate(term, site);
    const projected =
        environment === null
            ? term
            : context.headers.project(environment, term, reports, context.bindings.syntax().span(node));
    if (projected === null) {
        return null;
    }
    const known = context.headers.types().calculations.answer(projected) ?? projected;
    if (!is<StaticValue>(context.headers.types().at(known).shape)) {
        demand(context, node, projected, null);
    }
    return known;
}

export function checkLiteral(
    context: mut<Context>,
    node: NodeId,
    expected: TypeId | null,
    reports: mut<Reports>,
): TypeId | null {
    const syntax = context.bindings.syntax();
    if (!isStaticLiteral(syntax, node)) {
        return null;
    }
    const data = syntax.production(node);
    const bool = is<StaticAtom>(data) && (data.same(staticTrueArgument) || data.same(staticFalseArgument));
    const fallback = is<TextLiteral>(data) ? kindString : bool ? kindBoolean : kindInt32;
    const domain = expected ?? context.headers.types().existingPrimitive(fallback);
    return staticLiteral(syntax, context.headers.editTypes(), node, domain, reports);
}

export function checkedTerm(context: mut<Context>, rows: TypedRows, root: ExpressionId): TypeId | null {
    let terms = new CalculationTerms();
    return terms.run(context, rows, root);
}

// The answer that the driver has for this declaration or request.
export function recall(context: Context, rows: mut<TypedRows>, node: NodeId, id: ExpressionId): void {
    const term = context.tried ? null : context.headers.learned(node);
    if (term === null) {
        return;
    }
    const domain = context.headers.types().staticDomain(term);
    if (domain !== null && domain.same(rows.expressions.at(id).type)) {
        const value = context.headers.types().staticValue(term);
        rows.known.learn(id, value);
    }
}

// Store the term on the ordinary root region, or the type of the local if there is no term. A move or a join can invalidate it.
export function remember(
    context: mut<Context>,
    rows: mut<TypedRows>,
    local: LocalId,
    node: NodeId,
    id: ExpressionId,
): void {
    if (!context.bindings.inputLocal(node) && !context.bindings.hasRequests(context.declaration)) {
        return;
    }
    const type = rows.locals.at(local).type;
    const term = termOf(context, rows, type, node, id);
    if (term !== null && is<Required>(rows.expressions.at(id).meaning) && context.bindings.inputLocal(node)) {
        demand(context, rows.expressions.at(id).node, term, null);
    }
    if (term === null && !rows.known.settled(id)) {
        return;
    }
    const region = rows.places.regions.root(local.position + 1);
    context.flow.inputs.insert(node.position, 0, region.position);
    const state = context.headers.editTypes().bounds.identify(term ?? type);
    context.flow.facts.set(region, state);
}

function termOf(context: mut<Context>, rows: TypedRows, type: TypeId, node: NodeId, id: ExpressionId): TypeId | null {
    if (!scalar(context.headers.types(), type)) {
        return null;
    }
    const row = rows.expressions.at(id);
    const meaning = row.meaning;
    if (is<StaticRead>(meaning)) {
        return meaning.term;
    }
    const learned = context.headers.learned(node) ?? context.headers.learned(row.node);
    const domain = learned === null ? null : context.headers.types().staticDomain(learned);
    if (domain !== null && domain.same(type)) {
        return learned;
    }
    if (!is<Required>(meaning) || context.asked || !context.bindings.inputLocal(node)) {
        return null;
    }
    return checkedTerm(context, rows, id);
}

// Whether a move or a join has ended the value of the local that is read here.
function ended(context: Context, site: NodeId, local: NodeId, reports: mut<Reports>): boolean {
    const fact = context.flow.staticFact(local);
    if (fact === null || fact.term !== null) {
        return false;
    }
    const syntax = context.bindings.syntax();
    reports.report(Finding.plain(issueLOCAL01, syntax.span(site), syntax.span(syntax.child(local, 0))));
    return true;
}

// The operand of a request takes the value of a constant local from its initializer, so the local has to be there still.
export function present(context: Context, operand: NodeId, reports: mut<Reports>): boolean {
    const end = context.bindings.syntax().subtreeEnd(operand);
    for (let i = operand.position; i < end; i += 1) {
        const site = new Id<Node>(i);
        const source = context.bindings.reads(site) ? context.bindings.value(site) : null;
        if (is<LocalValue>(source) && ended(context, site, source.site, reports)) {
            return false;
        }
    }
    return true;
}

// A diagnostic follows the immutable names from the requested place to the first running input.
function unavailable(context: Context, site: NodeId, root: NodeId, reports: mut<Reports>): boolean {
    const syntax = context.bindings.syntax();
    let queue = new IdList<Node>();
    let parent = new PairIndex();
    queue.append(root);
    for (let i: uint32 = 0; i < queue.count(); i += 1) {
        const node = queue.at(i);
        const data = syntax.production(node);
        const first = is<Local>(data) ? data.value.of(node) : node;
        const end = syntax.subtreeEnd(first);
        for (let j = first.position; j < end; j += 1) {
            const item = new Id<Node>(j);
            if (!context.bindings.reads(item)) {
                continue;
            }
            const read = context.bindings.value(item);
            if (read === null) {
                return true;
            }
            if (is<LocalValue>(read)) {
                if (read.site.position >= node.position || context.headers.learned(read.site) !== null) {
                    continue;
                }
                const binding = syntax.production(read.site);
                if (is<Local>(binding) && binding.role.same(localConst)) {
                    if (parent.insert(read.site.position, 0, i) === null) {
                        queue.append(read.site);
                    }
                    continue;
                }
            } else if (!is<ParameterValue>(read)) {
                continue;
            }
            let path = new IdList<Node>();
            let index: uint32 | null = i;
            while (index !== null) {
                const step = queue.at(index);
                if (!step.same(site)) {
                    path.append(step);
                }
                index = parent.lookup(step.position, 0);
            }
            let places = createList<Span>();
            for (let k = path.count(); k > 0; k -= 1) {
                appendRow(places, syntax.span(path.at(k - 1)));
            }
            const why = new Advice(issueCONST03, null, null, "This input is known only when the program runs.");
            reports.report(Finding.compared(why, syntax.span(site), syntax.span(item), move(places)));
            return true;
        }
    }
    return false;
}

// The term before fitting belongs to the entire argument, including a selected field.
function originalTerm(context: Context, site: NodeId): TypeId | null {
    if (context.bindings.computedExtent(site)) {
        const answer = context.headers.learned(site);
        if (answer !== null) {
            return answer;
        }
        return context.headers.types().calculations.input(site);
    }
    const source = context.bindings.inputSource(site);
    if (is<ConstantValue>(source)) {
        return context.headers.term(source.owner);
    }
    if (is<LocalValue>(source)) {
        const fact = context.flow.staticFact(source.site);
        const known =
            fact === null || fact.term === null ? null : subjectType(context.headers.types().bounds.subject(fact.term));
        if (known !== null && context.headers.types().staticDomain(known) !== null) {
            return known;
        }
        return context.asked ? context.headers.learned(source.site) : null;
    }
    return isStaticLiteral(context.bindings.syntax(), site) ? null : context.headers.typeAt(site);
}

export function staticGrades(context: Context, list: NodeId, actuals: TypeRange, grades: mut<Uint32Vector>): void {
    const syntax = context.bindings.syntax();
    const first = argumentStart(syntax, list);
    const count = syntax.childCount(list) - first;
    const types = context.headers.types();
    for (let i: uint32 = 0; i < count; i += 1) {
        const site = syntax.child(list, i + first);
        const original = originalTerm(context, site);
        const domain = original === null ? null : types.staticDomain(original);
        const target = i < actuals.count ? types.staticDomain(types.argument(actuals, i)) : null;
        grades.append(domain !== null && target !== null && !domain.same(target) ? 1 : 0);
    }
}

function value(context: mut<Context>, site: NodeId, binder: NodeId | null, reports: mut<Reports>): TypeId | null {
    const syntax = context.bindings.syntax();
    if (context.bindings.computedExtent(site)) {
        if (context.headers.learned(site) === null && unavailable(context, site, site, reports)) {
            return null;
        }
        const term = originalTerm(context, site);
        if (term === null && !context.headers.unanswered(site)) {
            reports.report(Finding.plain(issueCONST03, syntax.span(site), null));
        }
        return term;
    }
    const source = context.bindings.inputSource(site);
    if (is<ConstantValue>(source)) {
        const term = originalTerm(context, site);
        if (term === null || context.bindings.associated(source.owner) === null) {
            return term;
        }
        return associated(context, site, term, reports);
    }
    if (is<LocalValue>(source)) {
        const data = syntax.production(source.site);
        if (is<Local>(data) && !data.role.same(localConst)) {
            reports.report(
                Finding.hinted(
                    issueCONST03,
                    syntax.span(site),
                    syntax.span(source.site),
                    "A mutable local has no compile-time value.",
                ),
            );
            return null;
        }
        if (is<Local>(data) && data.annotation !== null && binder !== null) {
            const declared = context.headers.typeAt(data.annotation.of(source.site));
            const formal = context.headers.typeAt(binder);
            const types = context.headers.types();
            const domain = formal === null ? null : types.staticDomain(formal);
            if (
                declared !== null &&
                domain !== null &&
                !types.open(declared) &&
                !compatibleDomain(types, declared, domain)
            ) {
                reports.report(Finding.plain(issueKIND03, syntax.span(site), syntax.span(binder)));
                return null;
            }
        }
        if (context.asked && context.headers.learned(source.site) === null) {
            return null;
        }
        if (ended(context, site, source.site, reports)) {
            return null;
        }
        if (context.headers.learned(source.site) === null && unavailable(context, site, source.site, reports)) {
            return null;
        }
        const term = originalTerm(context, site);
        if (term !== null) {
            return term;
        }
        // Nobody asked for the value any more, so it says nothing.
        if (context.headers.unanswered(source.site)) {
            return null;
        }
        if (context.flow.refused.lookup(source.site.position, 0) !== null) {
            return null;
        }
    }
    if (is<ParameterValue>(source)) {
        reports.report(
            Finding.hinted(issueCONST03, syntax.span(site), null, "A parameter gets its value when the program runs."),
        );
        return null;
    }
    reports.report(Finding.plain(issueKIND03, syntax.span(site), binder === null ? null : syntax.span(binder)));
    return null;
}

// Direct arguments, constructor heads, local annotations, patterns and arrows all use the same prepared ranges.
export function resolve(context: mut<Context>, site: NodeId, reports: mut<Reports>): boolean {
    const count = context.headers.inputs(site);
    if (count === 0) {
        return true;
    }
    let terms = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const input = context.headers.input(site, i);
        const data = context.bindings.staticInput(input);
        const term = value(context, input, data === null ? null : data.binder, reports);
        if (term === null) {
            return false;
        }
        terms.append(term);
    }
    const applications = context.headers.resolve(context.bindings, site, terms, reports);
    if (applications === null) {
        return false;
    }
    const before = reports.findingCount();
    return (
        checkApplications(context.bindings, context.headers, applications, reports) && reports.findingCount() === before
    );
}

// Candidates can have different static arguments and proof scopes.
// The declaration keeps its template through all these reads.
export function resolvedType(context: mut<Context>, site: NodeId, reports: mut<Reports>): TypeId | null {
    return resolve(context, site, reports) ? normalize(context, site, reports) : null;
}

function normalize(context: mut<Context>, site: NodeId, reports: mut<Reports>): TypeId | null {
    const template = context.headers.typeAt(site);
    if (template === null || !context.headers.types().open(template)) {
        return template;
    }
    const span = context.bindings.syntax().span(site);
    const application = context.application;
    const projected = application === null ? template : context.headers.project(application, template, reports, span);
    if (projected === null || context.headers.types().equations.count() === 0) {
        return projected;
    }
    const subject = context.headers.subjectAt(context.bindings, site, projected);
    return reduce(context.bindings, context.headers, subject, span, reports);
}

// The same literal can fit one declaration and be outside the domain of another.
export function writtenType(
    context: mut<Context>,
    site: NodeId,
    binder: NodeId,
    domain: TypeId | null,
    reports: mut<Reports>,
): TypeId | null {
    if (domain !== null && context.bindings.inputSource(site) !== null && context.bindings.staticInput(site) === null) {
        const term = value(context, site, binder, reports);
        if (term === null) {
            return null;
        }
        const use = new FitSite(context.bindings.syntax().span(site), context.bindings.syntax().span(binder));
        return fit(context.headers.editTypes(), term, domain, use, reports);
    }
    if (!resolve(context, site, reports)) {
        return null;
    }
    if (context.headers.typeAt(site) !== null) {
        const written = normalize(context, site, reports);
        if (written === null) {
            return null;
        }
        if (domain === null || context.headers.types().staticDomain(written) === null) {
            return written;
        }
        return fit(context.headers.editTypes(), written, domain, context.bindings.syntax().span(site), reports);
    }
    const syntax = context.bindings.syntax();
    // A name of a value may fit another overload. Here the parameter requires a type.
    if (!isStaticLiteral(syntax, site) && context.bindings.inputSource(site) === null) {
        throw new Error("Expected a written type argument");
    }
    const term = domain === null ? null : staticLiteral(syntax, context.headers.editTypes(), site, domain, reports);
    if (term === null && !reports.stopped()) {
        reports.report(Finding.plain(issueKIND03, syntax.span(site), syntax.span(binder)));
    }
    return term;
}
