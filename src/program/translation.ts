import type { TypeId } from "../types/type-rows.js";
import type { Arena } from "../base/arena.js";
import type { Body } from "../core/body.js";
import type { Constant } from "../core/constant.js";
import type { Reports } from "../diagnostics/reports.js";
import { arrowsOf, lower } from "../lowering/lower.js";
import type { DeclarationId } from "../names/declaration.js";
import { typeParameterCount } from "../names/inputs.js";
import type { Bindings } from "../names/scopes.js";
import { type borrow, Error, is, move, type mut, type owned } from "../platform/core.js";
import { type List, rowAt } from "../platform/list.js";
import type { InstanceKey } from "../core/key.js";
import type { Headers } from "../signatures/completed.js";
import { Constructor, ModuleConstant, Routine } from "../syntax/declaration.js";
import { routineFunction, routineMethod, routineStaticMethod } from "../syntax/declaration-roles.js";
import { kindVoid } from "../types/domains.js";
import { initializer } from "../typing/fragment.js";
import type { TypedBody, TypedRows } from "../typing/body.js";
import { ArrowBodies, checkBody } from "../typing/check.js";
import { Context, Unit, unwritten } from "../typing/context.js";
import { declaredOwner } from "../typing/targets.js";
import { Trials } from "../typing/trials.js";
import type { Demand } from "./demand.js";
import { ResolvedTargets } from "./targets.js";

export function generic(bindings: Bindings, headers: Headers, id: DeclarationId): boolean {
    if (typeParameterCount(bindings.syntax(), bindings.definition(id)) !== 0) return true;
    const owner = declaredOwner(bindings, headers, id);
    return owner !== null && headers.types().open(owner);
}

// A requirement of an interface and an external operation have a signature and no body.
export function written(bindings: Bindings, headers: Headers, id: DeclarationId): boolean {
    if (headers.bodyResult(id) === null) return false;
    const data = bindings.syntax().production(bindings.definition(id));
    return !is<Routine>(data) || data.body !== null;
}

// The definition of something generic. It stands for every application, and only its template has a body.
export function symbolic(bindings: Bindings, headers: Headers, key: InstanceKey): boolean {
    if (key.actuals.open || key.actuals.count !== typeParameterCount(bindings.syntax(), bindings.definition(key.declaration))) return true;
    return key.owner !== null && headers.types().open(key.owner);
}

// An ordinary helper of a template can enter two effect graphs. Check its source only once.
export class Source {
    private readonly declaration: DeclarationId;
    private readonly body: TypedBody;

    constructor(declaration: DeclarationId, body: owned<TypedBody>) {
        this.declaration = declaration;
        this.body = move(body);
    }

    rows(): borrow<TypedRows, this> { return this.body.rows; }

    result(): TypeId { return this.body.result.type; }

    translate(headers: mut<Headers>, demand: mut<Demand>, constants: mut<Arena<Constant>>,
        reports: mut<Reports>): List<Body> | null {
        if (!demand.calls(headers, this.declaration, this.body, reports)) return null;
        const arrows = arrowsOf(this.body.rows, demand.arrows.count());
        const lowered = lower(this.body, arrows, new ResolvedTargets(headers, demand), constants, reports);
        demand.arrows.append(arrows);
        if (lowered !== null && !demand.suspending(headers, this.declaration, rowAt(lowered, 0), reports)) return null;
        return move(lowered);
    }
}

// First check the exact initializer expression. No return statement in the surrounding source can supply evidence.
export function request(bindings: Bindings, headers: mut<Headers>, id: DeclarationId, reports: mut<Reports>): Source | null {
    const node = bindings.definition(id);
    const data = bindings.syntax().production(node);
    if (!is<ModuleConstant>(data)) throw new Error("Expected a module initializer");
    const unit = new Unit(id, null, headers.types().existingPrimitive(kindVoid));
    const bodies = new ArrowBodies();
    let trials = new Trials();
    let context = new Context(bindings, headers, bodies, trials, unit);
    const body = initializer(context, node, data, reports);
    if (body === null) return null;
    return new Source(id, move(body));
}

export function check(bindings: Bindings, headers: mut<Headers>, id: DeclarationId, reports: mut<Reports>): Source | null {
    const node = bindings.definition(id);
    const data = bindings.syntax().production(node);
    if (is<Routine>(data)) {
        const role = data.modifiers.role;
        if (!role.same(routineFunction) && !role.same(routineMethod) && !role.same(routineStaticMethod)) return unwritten(node);
    } else if (!is<Constructor>(data)) return unwritten(node);
    const result = headers.bodyResult(id);
    if (result === null) return unwritten(node);
    const bodies = new ArrowBodies();
    let trials = new Trials();
    let context = new Context(bindings, headers, bodies, trials, new Unit(id, null, result));
    const body = checkBody(context, reports);
    return body === null ? null : new Source(id, move(body));
}
