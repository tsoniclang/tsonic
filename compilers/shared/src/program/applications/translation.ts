import { refinement } from "../../signatures/inputs/inputs.js";
import { IdList } from "../../base/identity/list.js";
import { Finding } from "../../diagnostics/finding.js";
import { issueKIND01 } from "../../diagnostics/codes.js";
import { DirectCall } from "../../typing/rows/expressions.js";
import { checkedTerm } from "../../typing/inputs/static.js";
import { checkExpression } from "../../typing/expressions/spine.js";
import { Request as ExpressionRequest } from "../../typing/choices/operands.js";
import { TypeApplication } from "../../syntax/nodes/type-syntax.js";
import { fit } from "../../types/formation/static.js";
import type { BodyStamps } from "../../core/bodies/structure.js";
import { chargeBodies } from "../../diagnostics/dimensions.js";
import { cloneBody, type Components } from "../../lowering/places/clones.js";
import { kindBoolean, kindNominal, kindUnion } from "../../types/domains/domains.js";
import type { SubstitutionMark } from "../../types/relations/requirements.js";
import { type TypeId, type TypeRow, SelectedCall, StaticCalculation } from "../../types/rows/type-rows.js";
import type { Arena } from "../../base/identity/arena.js";
import type { Body } from "../../core/bodies/body.js";
import type { Constant } from "../../core/storage/constant.js";
import type { Reports, TrialFindings } from "../../diagnostics/reports.js";
import { withoutIdleNames } from "../../instances/tidy.js";
import { LoweringInputs, arrowsOf, lower } from "../../lowering/statements/lower.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import {
    type ImplicitlyCopyable,
    type borrow,
    Error,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount, swapRows } from "../../platform/list.js";
import type { InstanceId, InstanceKey } from "../../core/storage/key.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { CallableHeader } from "../../signatures/types/publication.js";
import { inferred, type ReturnSource } from "../../signatures/types/results.js";
import { ModuleConstant } from "../../syntax/nodes/declaration.js";
import { kindVoid } from "../../types/domains/domains.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type CalculationMark, Request } from "../../types/rows/environments.js";
import type { Scalar } from "../../types/domains/value.js";
import { Return, Sequence } from "../../typing/rows/statements.js";
import { declareQuote, initializer, question } from "../../typing/bodies/fragment.js";
import { type TypedBody, TypedRows } from "../../typing/rows/body.js";
import { ArrowBodies, checkBody } from "../../typing/bodies/check.js";
import { Context, Unit } from "../../typing/context/context.js";
import { forwarded } from "../../typing/bodies/forwarding.js";
import { type Returned, Unresolved } from "../../typing/rows/returned.js";
import { declaredOwner } from "../../typing/rows/targets.js";
import { Trials } from "../../typing/context/trials.js";
import type { Demand } from "./demand.js";
import { ResolvedTargets } from "./targets.js";

export function generic(bindings: Bindings, headers: Headers, id: DeclarationId): boolean {
    if (bindings.template(bindings.definition(id))) {
        return true;
    }
    const owner = declaredOwner(bindings, headers, id);
    return owner !== null && headers.types().open(owner);
}

// The definition of something generic. It stands for every application, and only its template has a body.
export function symbolic(bindings: Bindings, headers: Headers, key: InstanceKey): boolean {
    if (key.quotes === null && bindings.quotedCount(key.declaration()) !== 0) {
        return true;
    }
    if (key.actuals.open || key.actuals.count !== bindings.typeCount(key.declaration())) {
        return true;
    }
    return key.owner !== null && headers.types().open(key.owner);
}

// Takes out the rows that nothing uses and asks for the layouts of the others. Null if the work is refused.
export class BodyOutput {
    constants: mut<Arena<Constant>, constants>;
    stamps: mut<BodyStamps, stamps>;

    constructor(constants: mut<Arena<Constant>>, stamps: mut<BodyStamps>) {
        this.constants = constants;
        this.stamps = stamps;
    }

    stored(
        this: mut<BodyOutput>,
        headers: mut<Headers>,
        demand: mut<Demand>,
        declaration: DeclarationId,
        lowered: owned<List<Body>>,
        reports: mut<Reports>,
    ): List<Body> | null {
        let rest = move(lowered);
        let bodies = createList<Body>();
        while (rowCount(rest) !== 0) {
            const body = popRow(rest);
            appendRow(bodies, withoutIdleNames(move(body), this.stamps));
        }
        // The last one came first.
        const count = rowCount(bodies);
        for (let i: uint32 = 0; i * 2 + 1 < count; i += 1) {
            swapRows(bodies, i, count - 1 - i);
        }
        return demand.stores(headers, declaration, bodies, reports) ? move(bodies) : null;
    }

    // An ordinary helper of a template can enter two effect graphs. Check its source only once.
}

export class Source {
    readonly declaration: DeclarationId;
    readonly body: TypedBody;

    constructor(declaration: DeclarationId, body: owned<TypedBody>) {
        this.declaration = declaration;
        this.body = move(body);
    }

    rows(): borrow<TypedRows, this> {
        return this.body.rows;
    }

    result(): TypeId {
        return this.body.result.type;
    }

    // The `return` expressions that gave the result.
    returns(): List<ReturnSource> {
        let result = createList<ReturnSource>();
        const returned: borrow<Returned | null> = this.body.returned;
        if (returned === null) {
            return move(result);
        }
        for (let position: uint32 = 0; position < rowCount(returned.sources); position += 1) {
            appendRow(result, rowAt(returned.sources, position));
        }
        return move(result);
    }

    // What a question is known to be without running it.
    scalar(): Scalar | string | null {
        const rows: borrow<TypedRows> = this.body.rows;
        const group = rows.statements.at(this.body.root).action;
        if (!is<Sequence>(group)) {
            throw new Error("Expected the body of a question");
        }
        const action = rows.statements.at(rows.child(group, group.count - 1)).action;
        if (!is<Return>(action) || action.value === null) {
            throw new Error("Expected the result of a question");
        }
        return rows.known.value(rows.expressions, action.value);
    }

    translate(
        headers: mut<Headers>,
        demand: mut<Demand>,
        output: mut<BodyOutput>,
        reports: mut<Reports>,
    ): List<Body> | null {
        if (!demand.calls(headers, this.declaration, this.body, reports)) {
            return null;
        }
        const first = demand.arrows.count();
        const arrows = arrowsOf(this.body.rows, first);
        const targets = new ResolvedTargets(headers, demand);
        const lowered = lower(output.stamps, this.body, new LoweringInputs(arrows, targets), output.constants, reports);
        demand.arrows.append(arrows);
        return lowered === null ? null : output.stored(headers, demand, this.declaration, move(lowered), reports);
    }

    // The same for the body of a declared function, which has callers.
    define(
        headers: mut<Headers>,
        demand: mut<Demand>,
        output: mut<BodyOutput>,
        reports: mut<Reports>,
    ): List<Body> | null {
        const bodies = this.translate(headers, demand, output, reports);
        return bodies !== null && demand.declares(headers, this.declaration, reports) ? move(bodies) : null;
    }
}

// What a check adds to the headers. An attempt that came to a function without a result leaves nothing but its work.
class Traces {
    readonly annotations: uint32;
    private readonly requirements: SubstitutionMark;
    private readonly checkpoint: CalculationMark;
    private readonly claims: uint32;
    private readonly findings: TrialFindings;

    constructor(headers: mut<Headers>, reports: mut<Reports>) {
        this.annotations = headers.annotationMark();
        this.requirements = headers.substitutionMark();
        this.checkpoint = headers.types().calculations.mark();
        this.claims = headers.claimMark();
        this.findings = reports.beginTrial();
    }

    keep(headers: mut<Headers>, reports: mut<Reports>): void {
        // A caller can request an early value before the next drain. Make all
        // accepted open dependencies visible together with the checked body.
        const end = headers.types().calculations.mark();
        for (let i = this.checkpoint.requests; i < end.requests; i += 1) {
            const use = headers.types().calculations.at(i);
            if (use.environment.actuals.open || headers.types().open(use.term)) {
                headers.editTypes().calculations.defer(i);
            }
        }
        headers.keepSubstitutions(this.requirements);
        reports.commitFlow(this.findings.count);
    }

    drop(headers: mut<Headers>, reports: mut<Reports>): void {
        headers.editTypes().calculations.rewind(this.checkpoint);
        headers.rewindClaims(this.claims);
        headers.rewindAnnotations(this.annotations);
        headers.rewindSubstitutions(this.requirements);
        reports.discardTrial(this.findings);
    }
}

// Quoted constants have a checked tree and no module initialization task.
export function moduleQuotes(bindings: Bindings, headers: mut<Headers>, reports: mut<Reports>): boolean {
    if (bindings.quotedClass() === null) {
        return true;
    }
    const bodies = new ArrowBodies();
    for (let i: uint32 = 0; i < bindings.count() && !reports.stopped(); i += 1) {
        const id = bindings.declarationAt(i);
        const node = bindings.definition(id);
        if (!bindings.quotedConstant(node) || bindings.associated(id) !== null || !bindings.whole(id).same(id)) {
            continue;
        }
        const unit = new Unit(id, null, headers.types().existingPrimitive(kindVoid));
        let trials = new Trials();
        let context = new Context(bindings, headers, bodies, trials, unit);
        let rows = new TypedRows();
        declareQuote(context, rows, node, reports);
    }
    return !reports.hasErrors();
}

// First check the exact initializer expression. No return statement in the surrounding source can supply evidence.
export function request(
    bindings: Bindings,
    headers: mut<Headers>,
    id: DeclarationId,
    reports: mut<Reports>,
): Source | Unresolved | null {
    const node = bindings.definition(id);
    const data = bindings.syntax().production(node);
    if (!is<ModuleConstant>(data)) {
        throw new Error("Expected a module initializer");
    }
    const unit = new Unit(id, null, headers.types().existingPrimitive(kindVoid));
    const bodies = new ArrowBodies();
    let trials = new Trials();
    const traces = new Traces(headers, reports);
    let context = new Context(bindings, headers, bodies, trials, unit);
    const body = initializer(context, node, data, reports);
    if (is<Unresolved>(body)) {
        traces.drop(headers, reports);
        return body;
    }
    if (headers.types().calculations.blocked !== null) {
        traces.drop(headers, reports);
        return null;
    }
    if (bindings.associated(id) !== null) {
        headers.rewindAnnotations(traces.annotations);
    }
    traces.keep(headers, reports);
    return body === null ? null : new Source(id, move(body));
}

// The value of an immutable local or of a request, inside a function. A static argument needs it, a test can do without.
export class Question implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly owner: DeclarationId;
    readonly needed: boolean;

    readonly request: Request | null;

    static required(bindings: Bindings, request: Request): Question {
        const node = request.node;
        const member = request.requireTrue ? null : bindings.memberAt(bindings.memberSite(node) ?? node);
        return new Question(node, member ?? request.environment.owner, true, request);
    }

    answered(headers: Headers): boolean {
        return this.request !== null && headers.types().calculations.answer(this.request.term) !== null;
    }

    key(): uint32 {
        return this.request === null ? 0 : this.request.term.position + 1;
    }

    record(bindings: Bindings, headers: mut<Headers>, term: TypeId, reports: mut<Reports>): boolean {
        const request = this.request;
        if (request === null) {
            headers.learn(this.node, term);
            return true;
        }
        const domain = headers.types().staticDomain(request.term);
        const site = bindings.syntax().span(request.node);
        const fitted = fit(headers.editTypes(), term, domain, site, reports);
        if (fitted === null) {
            return false;
        }
        headers.editTypes().calculations.supply(request.term, fitted);
        return true;
    }

    constructor(node: NodeId, owner: DeclarationId, needed: boolean, request: Request | null) {
        this.request = request;
        this.node = node;
        this.owner = owner;
        this.needed = needed;
    }
}

// Checks a local or a request by itself. The body around it reports what is wrong there.
/** [lld] Select an ordinary read-only boolean call once in its declaration scope.
 * Publish only the selected term. Inference may ask for a missing result first.
 */
export function declareCheck(
    bindings: Bindings,
    headers: mut<Headers>,
    node: NodeId,
    reports: mut<Reports>,
): boolean | Unresolved {
    const syntax = bindings.syntax();
    const owner = bindings.ownerOf(node);
    if (owner === null) {
        throw new Error("Missing owner of a check");
    }
    const before = reports.findingCount();
    const traces = new Traces(headers, reports);
    const bodies = new ArrowBodies();
    let trials = new Trials();
    const expected = headers.types().existingPrimitive(kindBoolean);
    let context = new Context(bindings, headers, bodies, trials, new Unit(owner, null, expected));
    context.asked = true;
    let rows = new TypedRows();
    const result = checkExpression(context, rows, new ExpressionRequest(node, expected, false), reports);
    const pending = context.trials.unresolved(reports);
    if (pending !== null) {
        traces.drop(context.headers, reports);
        return pending;
    }
    const call = result === null ? null : rows.expressions.at(result).meaning;
    const term = result === null ? null : checkedTerm(context, rows, result);
    if (reports.findingCount() !== before || reports.stopped()) {
        traces.keep(context.headers, reports);
        return false;
    }
    if (term === null || !is<DirectCall>(call) || call.quotes !== null ||
        !is<StaticCalculation>(context.headers.types().at(term).shape) ||
        !context.headers.types().resultType(call.target.header.signature).same(expected)) {
        traces.keep(context.headers, reports);
        reports.report(Finding.plain(issueKIND01, syntax.span(node), null));
        return false;
    }
    const signature = call.target.header.signature;
    for (let i: uint32 = 0; i < call.count; i += 1) {
        if (!context.headers.types().input(signature, i).access.read()) {
            traces.keep(context.headers, reports);
            reports.report(Finding.plain(issueKIND01, syntax.span(node), bindings.syntax().span(bindings.nameNode(call.target.declaration))));
            return false;
        }
    }
    traces.keep(context.headers, reports);
    const marker = refinement(bindings, owner);
    if (marker !== null && marker.same(node)) {
        const row = context.headers.types().at(term).shape;
        if (!is<StaticCalculation>(row) || !is<SelectedCall>(row.operation)) {
            throw new Error("Missing predicate selection");
        }
        let base: TypeId | null = null;
        for (let i: uint32 = 0; i < row.operands.count; i += 1) {
            const input = syntax.child(node, i + 2);
            const argument = context.headers.types().argument(row.operands, i);
            if (bindings.hole(input)) {
                base = argument;
            } else if (context.headers.types().staticDomain(argument) === null) {
                reports.report(Finding.plain(issueKIND01, syntax.span(input), null));
                return false;
            }
        }
        if (base === null) {
            reports.report(Finding.plain(issueKIND01, syntax.span(node), null));
            return false;
        }
        const type = context.headers.editTypes().refined(base, row.operation, row.operands);
        context.headers.learn(node, type);
        return true;
    }
    let inputs = new IdList<TypeRow>();
    for (let i: uint32 = 0; ; i += 1) {
        const parameter = context.headers.types().parameterAt(owner, i);
        if (parameter === null) {
            break;
        }
        inputs.append(parameter);
    }
    let types = context.headers.editTypes();
    const environment = types.environment(owner, inputs, null);
    const index = types.calculations.mark().requests;
    types.calculations.request(new Request(term, environment, node, syntax.span(node), true));
    types.calculations.defer(index);
    return true;
}

export function ask(
    bindings: Bindings,
    headers: mut<Headers>,
    step: Question,
    reports: mut<Reports>,
): Source | Unresolved | null {
    const member = step.request !== null && !step.request.requireTrue && bindings.associated(step.owner) !== null;
    const node = member ? bindings.definition(step.owner) : step.node;
    const owner = step.owner;
    const traces = new Traces(headers, reports);
    const unit = new Unit(owner, null, headers.types().existingPrimitive(kindVoid));
    const bodies = new ArrowBodies();
    let trials = new Trials();
    let context = new Context(bindings, headers, bodies, trials, unit);
    context.asked = true;
    const data = bindings.syntax().production(node);
    if (step.request !== null) {
        context.application = step.request.environment;
        if (member) {
            const path = bindings.memberSite(step.node);
            if (path !== null && !path.same(node)) {
                context.selection = path;
            }
        }
    }
    const body = is<ModuleConstant>(data)
        ? initializer(context, node, data, reports)
        : question(context, node, step.request !== null && step.request.requireTrue ? step.request.term : null, reports);
    if (step.needed && is<TypeApplication>(data) && !is<Unresolved>(body)) {
        traces.keep(headers, reports);
    } else {
        traces.drop(headers, reports);
    }
    if (is<Unresolved>(body)) {
        return body;
    }
    return body === null || reports.stopped() ? null : new Source(owner, move(body));
}

// What the body of the declaration says, or the call that stands for one.
function bodyOf(context: mut<Context>, reports: mut<Reports>): TypedBody | Unresolved | null {
    const header = context.headers.at(context.declaration);
    return is<CallableHeader>(header) && header.external !== null
        ? forwarded(context, reports)
        : checkBody(context, reports);
}

// The body of a function. If its result is not written, the body decides it, also if the header has it already.
export function check(
    bindings: Bindings,
    headers: mut<Headers>,
    id: DeclarationId,
    reports: mut<Reports>,
): Source | Unresolved | null {
    const result = headers.bodyResult(id);
    if (result === null ? !headers.openResult(id) : !headers.runs(bindings, id)) {
        throw new Error("Expected a function with a body");
    }
    const bodies = new ArrowBodies();
    let trials = new Trials();
    const traces = new Traces(headers, reports);
    let context = new Context(
        bindings,
        headers,
        bodies,
        trials,
        new Unit(id, null, inferred(bindings.syntax(), bindings.definition(id)) ? null : result),
    );
    const body = bodyOf(context, reports);
    if (is<Unresolved>(body)) {
        traces.drop(headers, reports);
        return body;
    }
    if (headers.types().calculations.blocked !== null) {
        traces.drop(headers, reports);
        return null;
    }
    traces.keep(headers, reports);
    return body === null ? null : new Source(id, move(body));
}

class Parts implements Components {
    private readonly headers: borrow<Headers, headers>;
    private readonly demand: borrow<Demand, demand>;
    private readonly owner: TypeId;
    private readonly union: boolean;

    constructor(headers: Headers, demand: Demand, owner: TypeId) {
        this.headers = headers;
        this.demand = demand;
        this.owner = owner;
        this.union = headers.types().kind(owner).same(kindUnion);
    }

    count(): uint32 {
        if (this.union) {
            return this.headers.types().alternativeCount(this.owner);
        }
        return this.demand.layouts.fieldCount(this.headers, this.owner);
    }

    type(position: uint32): TypeId {
        if (this.union) {
            return this.headers.types().alternative(this.owner, position);
        }
        return this.demand.layouts.field(this.headers, this.owner, position).type;
    }

    lent(position: uint32): boolean {
        return !this.union && !this.demand.layouts.field(this.headers, this.owner, position).content.owned();
    }

    target(position: uint32): InstanceId | null {
        return this.lent(position) ? null : this.demand.followed.clones.at(this.type(position));
    }
}

export function components(
    headers: mut<Headers>,
    demand: mut<Demand>,
    position: uint32,
    reports: mut<Reports>,
): boolean {
    const owner = demand.key(position).owner;
    if (owner === null) {
        throw new Error("A copy body needs a type");
    }
    const node = demand.followed.clones.origin(position).node;
    const site = demand.span(node);
    const nominal = headers.types().kind(owner).same(kindNominal);
    const count = new Parts(headers, demand, owner).count();
    if (!reports.admitWork(chargeBodies, count, site)) {
        return false;
    }
    demand.layouts.include(headers, owner);
    if (headers.types().kind(owner).same(kindUnion)) {
        demand.layouts.include(headers, headers.types().existingPrimitive(kindBoolean));
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        if (nominal) {
            const field = demand.bindings.fieldAt(headers.types().nominalOwner(owner), i);
            if (headers.resolveComponent(demand.bindings, owner, field, site, reports) === null) {
                return false;
            }
        }
        const parts = new Parts(headers, demand, owner);
        if (parts.lent(i)) {
            continue;
        }
        const child = parts.type(i);
        if (!demand.copy(headers, child, node, reports)) {
            return false;
        }
    }
    return true;
}

export function generated(
    headers: mut<Headers>,
    demand: mut<Demand>,
    position: uint32,
    reports: mut<Reports>,
    stamps: mut<BodyStamps>,
): List<Body> | null {
    if (!components(headers, demand, position, reports)) {
        return null;
    }
    const owner = demand.key(position).owner;
    if (owner === null) {
        throw new Error("A copy body needs a type");
    }
    const origin = demand.followed.clones.origin(position);
    const parts = new Parts(headers, demand, owner);
    const logical = headers.types().kind(owner).same(kindUnion) ? headers.types().existingPrimitive(kindBoolean) : null;
    let result = createList<Body>();
    appendRow(result, cloneBody(stamps, origin, owner, parts, logical));
    return move(result);
}
