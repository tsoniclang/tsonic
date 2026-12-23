import type { Reports } from "../diagnostics/reports.js";
import type { DeclarationId } from "../names/declaration.js";
import type { ImplicitlyCopyable, mut } from "../platform/core.js";
import type { Span } from "../source/span.js";
import type { Environment } from "../types/environments.js";
import { noArguments, type TypeId, type TypeList, type TypeRange } from "../types/type-rows.js";
import type { Bindings } from "../names/scopes.js";
import { AppliedOperation, appliedRules } from "./applied.js";
import type { Headers } from "./completed.js";
import { CallableHeader } from "./publication.js";

// A generic method can mention both its class's parameters and its own.
// Substitute the owner first. The argument types themselves are already in the caller's scope.
export class Specialization implements ImplicitlyCopyable {
    readonly enclosing: Environment | null;
    readonly callable: Environment | null;

    constructor(enclosing: Environment | null, callable: Environment | null) {
        this.enclosing = enclosing;
        this.callable = callable;
    }

    actuals(): TypeRange {
        return this.callable === null ? noArguments : this.callable.actuals;
    }

    project(headers: mut<Headers>, template: TypeId, site: Span, reports: mut<Reports>): TypeId | null {
        if (!headers.types().open(template)) return template;
        const enclosing = this.enclosing;
        const outer = enclosing === null ? template : headers.project(enclosing, template, reports, site);
        const callable = this.callable;
        if (outer === null || callable === null || !headers.types().open(outer)) return outer;
        return headers.project(callable, outer, reports, site);
    }

    signature(bindings: Bindings, headers: mut<Headers>, template: CallableHeader, site: Span, reports: mut<Reports>): CallableHeader | null {
        const signature = this.project(headers, template.signature, site, reports);
        if (signature === null) return null;
        const result = this.project(headers, template.bodyResult, site, reports);
        if (result === null) return null;
        const rules = template.external;
        if (rules === null) return new CallableHeader(signature, template.receiver, result, null);
        const operation = new AppliedOperation(rules, template.signature, signature, this.enclosing, this.callable);
        const closed = appliedRules(bindings, headers, operation, site, reports);
        return closed === null ? null : new CallableHeader(signature, template.receiver, result, closed);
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
            if (enclosing === null) return null;
        }
        if (argumentsList.count() === 0) return new Specialization(enclosing, null);
        const parameters = headers.bind(this.declaration, argumentsList, reports, site);
        return parameters === null ? null : new Specialization(enclosing, parameters);
    }
}
