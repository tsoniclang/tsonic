import { kindNominal } from "../../types/domains/domains.js";
import type { Subject } from "../../types/formation/bounds.js";
import { type TypeId, type TypeRange, type TypeList, type TypeRow, Variable } from "../../types/rows/type-rows.js";
import { type ImplicitlyCopyable, move, type mut, type uint32 } from "../../platform/core.js";
import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import { writtenCount, requiredCount } from "../../names/bindings/arguments.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Environment } from "../../types/rows/environments.js";
import type { Types } from "../../types/formation/formation.js";
import type { SignatureFormation } from "../types/annotations.js";
import { type Application, omissions } from "../inputs/kinds.js";

// Domain entries are declaration parameters, not consecutive hole indices.
// Keep fixed inputs of a partially applied nominal head in the substitution.
export function tuple(
    types: mut<Types>,
    entries: TypeRange,
    argumentsList: TypeList,
    result: TypeId | null,
): Environment {
    const first = types.variable(types.argument(entries, 0));
    const owner = first.declaration;
    const nominal = result !== null && types.kind(result).same(kindNominal) && types.nominalOwner(result).same(owner);
    let args = new IdList<TypeRow>();
    let next: uint32 = 0;
    for (let i: uint32 = 0; i < entries.count; i += 1) {
        const variable = types.variable(types.argument(entries, i));
        while (next < variable.position) {
            if (result !== null && nominal && next < types.argumentCount(result)) {
                args.append(types.argument(result, next));
            } else {
                args.append(types.parameter(owner, next));
            }
            next += 1;
        }
        args.append(argumentsList.at(i));
        next += 1;
    }
    if (result !== null && nominal) {
        while (next < types.argumentCount(result)) {
            args.append(types.argument(result, next));
            next += 1;
        }
    }
    return types.environment(owner, args, null);
}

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
    if (
        application.first() === 0 &&
        formation.annotations.get(application.target) === null &&
        writtenCount(syntax, application.target) < requiredCount(syntax, syntax.definition(owner.position))
    ) {
        return null;
    }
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
    return formation.substitutions.complete(
        types,
        omissions(syntax, owner),
        actuals,
        reports,
        syntax.span(application.target),
    )
        ? move(actuals)
        : null;
}
