import type { Subject } from "../../types/formation/bounds.js";
import { type TypeList, type TypeRow, Variable } from "../../types/rows/type-rows.js";
import { type ImplicitlyCopyable, move, type mut, type uint32 } from "../../platform/core.js";
import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Environment } from "../../types/rows/environments.js";
import type { Types } from "../../types/formation/formation.js";
import type { SignatureFormation } from "../types/annotations.js";
import type { Application } from "../inputs/kinds.js";

export class Filled implements ImplicitlyCopyable {
    readonly parameter: Variable;
    readonly actual: Subject;
    readonly scope: Environment | null;
    readonly enclosing: Environment | null;

    constructor(parameter: Variable, actual: Subject, scope: Environment | null, enclosing: Environment | null) {
        this.parameter = parameter;
        this.actual = actual;
        this.scope = scope;
        this.enclosing = enclosing;
    }

    static at(types: Types, scope: Environment, enclosing: Environment | null, slot: uint32): Filled {
        return new Filled(
            new Variable(scope.owner, slot, false),
            types.argument(scope.actuals, slot),
            scope,
            enclosing,
        );
    }
}

// The arguments of an application with the defaults behind them. Null if one has a finding. The parameters before a default are open.
export function actualsOf(
    syntax: Syntax,
    application: Application,
    types: mut<Types>,
    formation: mut<SignatureFormation>,
    reports: mut<Reports>,
): TypeList | null {
    const owner = application.owner;
    let actuals = new IdList<TypeRow>();
    for (let slot: uint32 = 0; slot < application.first(); slot += 1) {
        actuals.append(types.parameter(owner, slot));
    }
    for (let slot = application.first(); slot < application.last(syntax); slot += 1) {
        const actual = formation.annotations.get(application.site(syntax, slot));
        if (actual === null) {
            return null;
        }
        actuals.append(actual);
    }
    return formation.substitutions.complete(types, owner, actuals, reports, syntax.span(application.target))
        ? move(actuals)
        : null;
}
