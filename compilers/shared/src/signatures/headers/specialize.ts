import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { ImplicitlyCopyable, mut } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import { Request, type Environment } from "../../types/rows/environments.js";
import { IdList } from "../../base/identity/list.js";
import { is, type uint32 } from "../../platform/core.js";
import { noArguments, SelectedCall, StaticCalculation, type TypeRow, type TypeId, type TypeList, type TypeRange } from "../../types/rows/type-rows.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { Actuals, AppliedOperation, appliedRules } from "./applied.js";
import type { Headers } from "../contracts/completed.js";
import { CallableHeader } from "../types/publication.js";

// A generic method can mention both its class's parameters and its own.
// Substitute the owner first. The argument types themselves are already in the caller's scope.
export class Specialization implements ImplicitlyCopyable {
    readonly enclosing: Environment | null;
    readonly callable: Environment | null;
    readonly locals: Environment | null;

    constructor(enclosing: Environment | null, callable: Environment | null, locals: Environment | null) {
        this.locals = locals;
        this.enclosing = enclosing;
        this.callable = callable;
    }

    actuals(): TypeRange {
        return this.callable === null ? noArguments : this.callable.actuals;
    }

    project(headers: mut<Headers>, template: TypeId, site: Span, reports: mut<Reports>): TypeId | null {
        const result = new Actuals(this.enclosing, this.callable).project(headers, template, site, reports);
        const locals = this.locals;
        if (locals === null || result === null || !headers.types().open(result)) {
            return result;
        }
        return headers.project(locals, result, reports, site);
    }

    /** [lld] Substitute the inputs of a selected check but keep the call itself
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

    checks(
        headers: mut<Headers>,
        owner: DeclarationId,
        consumer: DeclarationId,
        site: Span,
        reports: mut<Reports>,
    ): boolean {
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
            if (!headers.types().open(term)) {
                headers.editTypes().calculations.request(new Request(term, use.environment, use.node, site, true));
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
                headers.editTypes().calculations.pattern(new Request(term, context, use.node, site, true));
            }
        }
    }

    signature(
        bindings: Bindings,
        headers: mut<Headers>,
        template: CallableHeader,
        site: Span,
        reports: mut<Reports>,
    ): CallableHeader | null {
        const signature = this.project(headers, template.signature, site, reports);
        if (signature === null) {
            return null;
        }
        const result = this.project(headers, template.bodyResult, site, reports);
        if (result === null) {
            return null;
        }
        const rules = template.external;
        if (rules === null) {
            return new CallableHeader(signature, template.receiver, result, null, template.suspension);
        }
        const operation = new AppliedOperation(
            rules,
            template.receiver,
            signature,
            new Actuals(this.enclosing, this.callable),
        );
        const closed = appliedRules(bindings, headers, operation, site, reports);
        return closed === null
            ? null
            : new CallableHeader(signature, template.receiver, result, closed, template.suspension);
    }
}

export class Application implements ImplicitlyCopyable {
    private readonly declaration: DeclarationId;
    private readonly owner: TypeId | null;

    constructor(declaration: DeclarationId, owner: TypeId | null) {
        this.declaration = declaration;
        this.owner = owner;
    }

    bind(headers: mut<Headers>, argumentsList: TypeList, site: Span, reports: mut<Reports>): Specialization | null {
        const owner = this.owner;
        let enclosing: Environment | null = null;
        if (owner !== null && headers.types().argumentCount(owner) !== 0) {
            enclosing = headers.receiver(owner, reports, site);
            if (enclosing === null) {
                return null;
            }
        }
        if (argumentsList.count() === 0) {
            return new Specialization(enclosing, null, null);
        }
        const parameters = headers.bind(this.declaration, argumentsList, reports, site);
        return parameters === null ? null : new Specialization(enclosing, parameters, null);
    }
}
