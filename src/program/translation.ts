import type { SubstitutionMark } from "../types/requirements.js";
import type { TypeId } from "../types/type-rows.js";
import type { Arena } from "../base/arena.js";
import type { Body } from "../core/body.js";
import type { Constant } from "../core/constant.js";
import type { Reports, TrialFindings } from "../diagnostics/reports.js";
import { withoutIdleNames } from "../instances/tidy.js";
import { arrowsOf, lower } from "../lowering/lower.js";
import type { DeclarationId } from "../names/declaration.js";
import { typeParameterCount } from "../names/inputs.js";
import type { Bindings } from "../names/scopes.js";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount, swapRows } from "../platform/list.js";
import type { InstanceKey } from "../core/key.js";
import type { Headers } from "../signatures/completed.js";
import type { ReturnSource } from "../signatures/results.js";
import { ComputedFunction, Constructor, ModuleConstant, Routine } from "../syntax/declaration.js";
import { routineFunction, routineMethod, routineStaticMethod } from "../syntax/declaration-roles.js";
import { kindVoid } from "../types/domains.js";
import type { NodeId } from "../syntax/node.js";
import { Id } from "../base/id.js";
import { Scalar } from "../types/value.js";
import { Return, type TypedStatement } from "../typing/statements.js";
import { initializer, question } from "../typing/fragment.js";
import type { TypedBody, TypedRows } from "../typing/body.js";
import { ArrowBodies, checkBody } from "../typing/check.js";
import { Context, Unit } from "../typing/context.js";
import { type Returned, Unresolved } from "../typing/returned.js";
import { declaredOwner } from "../typing/targets.js";
import { Trials } from "../typing/trials.js";
import type { Demand } from "./demand.js";
import { ResolvedTargets } from "./targets.js";

export function generic(bindings: Bindings, headers: Headers, id: DeclarationId): boolean {
    if (bindings.template(bindings.definition(id))) return true;
    const owner = declaredOwner(bindings, headers, id);
    return owner !== null && headers.types().open(owner);
}

// A requirement of an interface and an external operation have a signature and no body. The body in a file for all targets
// that is not in force does not count.
export function written(bindings: Bindings, headers: Headers, id: DeclarationId): boolean {
    if (headers.bodyResult(id) === null || bindings.syntax().outlined(bindings.definition(id))) return false;
    const data = bindings.syntax().production(bindings.definition(id));
    if (is<Constructor>(data)) return data.body !== null;
    return !is<Routine>(data) || data.body !== null;
}

// The definition of something generic. It stands for every application, and only its template has a body.
export function symbolic(bindings: Bindings, headers: Headers, key: InstanceKey): boolean {
    if (key.quotes === null && bindings.quotedCount(key.declaration) !== 0) return true;
    if (key.actuals.open || key.actuals.count !== typeParameterCount(bindings.syntax(), bindings.definition(key.declaration))) return true;
    return key.owner !== null && headers.types().open(key.owner);
}

// Takes out the rows that nothing uses and asks for the layouts of the others. Null if the work is refused.
export function stored(headers: mut<Headers>, demand: mut<Demand>, declaration: DeclarationId, lowered: owned<List<Body>>,
    reports: mut<Reports>): List<Body> | null {
    let rest = move(lowered);
    let bodies = createList<Body>();
    while (rowCount(rest) !== 0) {
        const body = popRow(rest);
        appendRow(bodies, withoutIdleNames(move(body)));
    }
    // The last one came first.
    const count = rowCount(bodies);
    for (let i: uint32 = 0; i * 2 + 1 < count; i += 1) swapRows(bodies, i, count - 1 - i);
    return demand.stores(headers, declaration, bodies, reports) ? move(bodies) : null;
}

// An ordinary helper of a template can enter two effect graphs. Check its source only once.
export class Source {
    readonly declaration: DeclarationId;
    readonly body: TypedBody;

    constructor(declaration: DeclarationId, body: owned<TypedBody>) {
        this.declaration = declaration;
        this.body = move(body);
    }

    rows(): borrow<TypedRows, this> { return this.body.rows; }

    result(): TypeId { return this.body.result.type; }

    // The `return` expressions that gave the result.
    returns(): List<ReturnSource> {
        let result = createList<ReturnSource>();
        const returned: borrow<Returned | null> = this.body.returned;
        if (returned === null) return move(result);
        for (let position: uint32 = 0; position < rowCount(returned.sources); position += 1) appendRow(result, rowAt(returned.sources, position));
        return move(result);
    }

    // What an initializer or a question is known to be without running it.
    scalar(): Scalar | null {
        const rows: borrow<TypedRows> = this.body.rows;
        const action = rows.statements.at(new Id<TypedStatement>(0)).action;
        if (!is<Return>(action) || action.value === null) throw new Error("Expected the result of an initializer");
        const value = rows.known.value(rows.expressions, action.value);
        return is<Scalar>(value) ? value : null;
    }

    translate(headers: mut<Headers>, demand: mut<Demand>, constants: mut<Arena<Constant>>,
        reports: mut<Reports>): List<Body> | null {
        if (!demand.calls(headers, this.declaration, this.body, reports)) return null;
        const first = demand.arrows.count();
        const arrows = arrowsOf(this.body.rows, first);
        const lowered = lower(this.body, arrows, new ResolvedTargets(headers, demand), constants, reports);
        demand.arrows.append(arrows);
        return lowered === null ? null : stored(headers, demand, this.declaration, move(lowered), reports);
    }
}

// What a check adds to the headers. An attempt that came to a function without a result leaves nothing but its work.
class Traces {
    private readonly annotations: uint32;
    private readonly requirements: SubstitutionMark;
    private readonly claims: uint32;
    private readonly findings: TrialFindings;

    constructor(headers: mut<Headers>, reports: mut<Reports>) {
        this.annotations = headers.annotationMark();
        this.requirements = headers.substitutionMark();
        this.claims = headers.claimMark();
        this.findings = reports.beginTrial();
    }

    keep(headers: mut<Headers>, reports: mut<Reports>): void {
        headers.keepSubstitutions(this.requirements);
        reports.commitFlow(this.findings.count);
    }

    drop(headers: mut<Headers>, reports: mut<Reports>): void {
        headers.rewindClaims(this.claims);
        headers.rewindAnnotations(this.annotations);
        headers.rewindSubstitutions(this.requirements);
        reports.discardTrial(this.findings);
    }
}

// First check the exact initializer expression. No return statement in the surrounding source can supply evidence.
export function request(bindings: Bindings, headers: mut<Headers>, id: DeclarationId,
    reports: mut<Reports>): Source | Unresolved | null {
    const node = bindings.definition(id);
    const data = bindings.syntax().production(node);
    if (!is<ModuleConstant>(data)) throw new Error("Expected a module initializer");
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
    traces.keep(headers, reports);
    return body === null ? null : new Source(id, move(body));
}

// Checks a local or a request by itself. The body around it reports what is wrong there.
export function ask(bindings: Bindings, headers: mut<Headers>, owner: DeclarationId, node: NodeId,
    reports: mut<Reports>): Source | Unresolved | null {
    const traces = new Traces(headers, reports);
    const unit = new Unit(owner, null, headers.types().existingPrimitive(kindVoid));
    const bodies = new ArrowBodies();
    let trials = new Trials();
    let context = new Context(bindings, headers, bodies, trials, unit);
    context.asked = true;
    const body = question(context, node, reports);
    traces.drop(headers, reports);
    if (is<Unresolved>(body)) return body;
    return body === null || reports.stopped() ? null : new Source(owner, move(body));
}

// The body of a function. If its result is open, the body decides it.
export function check(bindings: Bindings, headers: mut<Headers>, id: DeclarationId,
    reports: mut<Reports>): Source | Unresolved | null {
    const node = bindings.definition(id);
    const data = bindings.syntax().production(node);
    if (is<Routine>(data)) {
        const role = data.modifiers.role;
        if (!role.same(routineFunction) && !role.same(routineMethod) && !role.same(routineStaticMethod)) throw new Error("Expected a function with a body");
    } else if (!is<Constructor>(data) && !is<ComputedFunction>(data)) throw new Error("Expected a function with a body");
    const result = headers.bodyResult(id);
    if (result === null && !headers.openResult(id)) throw new Error("Missing result of a function");
    const bodies = new ArrowBodies();
    let trials = new Trials();
    const traces = new Traces(headers, reports);
    let context = new Context(bindings, headers, bodies, trials, new Unit(id, null, result));
    const body = checkBody(context, reports);
    if (is<Unresolved>(body)) {
        traces.drop(headers, reports);
        return body;
    }
    traces.keep(headers, reports);
    return body === null ? null : new Source(id, move(body));
}
