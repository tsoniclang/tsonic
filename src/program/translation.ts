import type { TypeId } from "../types/type-rows.js";
import type { Arena } from "../base/arena.js";
import type { Body } from "../core/body.js";
import type { Constant } from "../core/constant.js";
import type { Reports } from "../diagnostics/reports.js";
import { arrowsOf, lower } from "../lowering/lower.js";
import type { DeclarationId } from "../names/declaration.js";
import { typeParameterCount } from "../names/inputs.js";
import type { Bindings } from "../names/scopes.js";
import { is, move, type mut, type owned } from "../platform/core.js";
import type { List } from "../platform/list.js";
import type { Headers } from "../signatures/completed.js";
import { Constructor, Routine } from "../syntax/declaration.js";
import { routineFunction, routineMethod, routineStaticMethod } from "../syntax/declaration-roles.js";
import type { TypedBody } from "../typing/body.js";
import { ArrowBodies, checkBody } from "../typing/check.js";
import { Context, Unit, unwritten } from "../typing/context.js";
import { declaredOwner } from "../typing/targets.js";
import type { Demand } from "./demand.js";
import { ResolvedTargets } from "./targets.js";

export function generic(bindings: Bindings, headers: Headers, id: DeclarationId): boolean {
    if (typeParameterCount(bindings.syntax(), bindings.definition(id)) !== 0) return true;
    const owner = declaredOwner(bindings, headers, id);
    return owner !== null && headers.types().open(owner);
}

// An ordinary helper of a template can enter two effect graphs. Check its source only once.
export class Source {
    private readonly declaration: DeclarationId;
    private readonly body: TypedBody;

    constructor(declaration: DeclarationId, body: owned<TypedBody>) {
        this.declaration = declaration;
        this.body = move(body);
    }

    result(): TypeId { return this.body.result.type; }

    translate(headers: mut<Headers>, demand: mut<Demand>, constants: mut<Arena<Constant>>,
        reports: mut<Reports>): List<Body> | null {
        if (!demand.calls(headers, this.declaration, this.body, reports)) return null;
        const arrows = arrowsOf(this.body.rows, demand.arrows.count());
        const lowered = lower(this.body, arrows, new ResolvedTargets(headers, demand), constants, reports);
        demand.arrows.append(arrows);
        return move(lowered);
    }
}

export function check(bindings: Bindings, headers: mut<Headers>, id: DeclarationId, reports: mut<Reports>): Source | null {
    const node = bindings.definition(id);
    const data = bindings.syntax().production(node);
    if (is<Routine>(data)) {
        const role = data.modifiers.role;
        if (!role.same(routineFunction) && !role.same(routineMethod) && !role.same(routineStaticMethod)) return unwritten(node);
        if (data.modifiers.suspension !== null) return unwritten(node);
    } else if (!is<Constructor>(data)) return unwritten(node);
    const result = headers.bodyResult(id);
    if (result === null) return unwritten(node);
    const bodies = new ArrowBodies();
    let context = new Context(bindings, headers, bodies, new Unit(id, null, result));
    const body = checkBody(context, reports);
    return body === null ? null : new Source(id, move(body));
}
