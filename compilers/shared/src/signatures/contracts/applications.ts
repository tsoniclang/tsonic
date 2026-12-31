import { appendRow, createList, popRow, rowCount } from "../../platform/list.js";
import type { Headers } from "./completed.js";
import type { Span } from "../../source/span.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { kindNominal } from "../../types/domains/domains.js";
import type { Subject } from "../../types/formation/bounds.js";
import {
    noArguments,
    StaticCalculation,
    SelectedCall,
    type TypeId,
    type TypeRange,
    type TypeList,
    type TypeRow,
    Variable,
} from "../../types/rows/type-rows.js";
import { is, type ImplicitlyCopyable, move, type mut, type uint32 } from "../../platform/core.js";
import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import { writtenCount, requiredCount } from "../../names/bindings/arguments.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { CheckApplication, CalculationSite, Request, type Environment } from "../../types/rows/environments.js";
import type { Types } from "../../types/formation/formation.js";
import type { SignatureFormation } from "../types/annotations.js";
import { type Application, omissions } from "../inputs/kinds.js";

// The arguments of the class and those of the operation.
export class Actuals implements ImplicitlyCopyable {
    readonly enclosing: Environment | null;
    readonly callable: Environment | null;

    constructor(enclosing: Environment | null, callable: Environment | null) {
        this.enclosing = enclosing;
        this.callable = callable;
    }

    project(headers: mut<Headers>, template: TypeId, site: Span, reports: mut<Reports>): TypeId | null {
        if (!headers.types().open(template)) {
            const types = headers.types();
            return is<StaticCalculation>(types.at(template).shape)
                ? (types.calculations.answer(template) ?? template)
                : template;
        }
        const enclosing = this.enclosing;
        const outer = enclosing === null ? template : headers.project(enclosing, template, reports, site);
        const callable = this.callable;
        if (outer === null || callable === null || !headers.types().open(outer)) {
            return outer;
        }
        return headers.project(callable, outer, reports, site);
    }

    /* Substitute the inputs of a selected check but keep the call itself
     * even when the ordinary substitution of that term would return a cached value.
     */
    projectCheck(headers: mut<Headers>, template: TypeId, site: Span, reports: mut<Reports>): TypeId | null {
        const shape = headers.types().at(template).shape;
        if (!is<StaticCalculation>(shape)) {
            return null;
        }
        const selection = shape.operation;
        if (!is<SelectedCall>(selection)) {
            return null;
        }
        let inputs = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < shape.operands.count; i += 1) {
            const input = headers.types().argument(shape.operands, i);
            const projected = this.project(headers, input, site, reports);
            if (projected === null) {
                return null;
            }
            inputs.append(projected);
        }
        let actuals = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < selection.actuals.count; i += 1) {
            const actual = headers.types().argument(selection.actuals, i);
            const projected = this.project(headers, actual, site, reports);
            if (projected === null) {
                return null;
            }
            actuals.append(projected);
        }
        const self = selection.self === null ? null : this.project(headers, selection.self, site, reports);
        if (self === null && selection.self !== null) {
            return null;
        }
        const args = headers.editTypes().list(actuals);
        const target = new SelectedCall(selection.target, self, args, selection.selection);
        const operands = headers.editTypes().list(inputs);
        return headers.editTypes().computation(new StaticCalculation(target, operands, shape.domain));
    }

    // Store the selected arguments. A forwarded use still names formals in its
    // caller, so project these at exactly the same time as the check itself.
    application(owner: DeclarationId, receiver: TypeId | null, site: Span): CheckApplication {
        const scope = this.callable;
        const args = scope === null ? noArguments : scope.actuals;
        return new CheckApplication(owner, receiver, args, site, null);
    }

    checkPath(
        headers: mut<Headers>,
        use: Request,
        application: CheckApplication,
        reports: mut<Reports>,
    ): uint32 | null {
        const site = application.site;
        let path = headers.editTypes().calculations.through(application);
        if (use.path === null) {
            return path;
        }
        let nested = createList<CheckApplication>();
        let current: uint32 | null = use.path;
        while (current !== null) {
            const step = headers.types().calculations.path(current);
            appendRow(nested, step);
            current = step.caller;
        }
        while (rowCount(nested) !== 0) {
            const step = popRow(nested);
            let values = new IdList<TypeRow>();
            for (let slot: uint32 = 0; slot < step.inputs.count; slot += 1) {
                const input = headers.types().argument(step.inputs, slot);
                const projected = this.project(headers, input, site, reports);
                if (projected === null) {
                    return null;
                }
                values.append(projected);
            }
            const type = step.receiver === null ? null : this.project(headers, step.receiver, site, reports);
            if (step.receiver !== null && type === null) {
                return null;
            }
            const inputs = headers.editTypes().list(values);
            path = headers
                .editTypes()
                .calculations.through(new CheckApplication(step.owner, type, inputs, step.site, path));
        }
        return path;
    }

    checks(
        headers: mut<Headers>,
        application: CheckApplication,
        consumer: DeclarationId,
        reports: mut<Reports>,
    ): boolean {
        const owner = application.owner;
        const site = application.site;
        for (let i: uint32 = 0; ; i += 1) {
            const use = headers.types().calculations.deferred(owner, i);
            if (use === null) {
                return true;
            }
            if (!use.requireTrue) {
                continue;
            }
            const term = this.projectCheck(headers, use.term, site, reports);
            if (term === null) {
                return false;
            }
            const path = this.checkPath(headers, use, application, reports);
            if (path === null) {
                return false;
            }
            if (!headers.types().open(term)) {
                headers
                    .editTypes()
                    .calculations.request(
                        new Request(term, use.environment, new CalculationSite(use.node, site), true, path),
                    );
            } else if (!owner.same(consumer)) {
                let inputs = new IdList<TypeRow>();
                for (let slot: uint32 = 0; ; slot += 1) {
                    const parameter = headers.types().parameterAt(consumer, slot);
                    if (parameter === null) {
                        break;
                    }
                    inputs.append(parameter);
                }
                const context = headers.editTypes().environment(consumer, inputs, null);
                headers
                    .editTypes()
                    .calculations.pattern(new Request(term, context, new CalculationSite(use.node, site), true, path));
            }
        }
    }
}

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
