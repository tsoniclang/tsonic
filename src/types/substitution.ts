import { type DeclarationId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { Span } from "../model/span.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import { TypeList, type Types } from "./formation.js";

type ValuePosition = "SIG01" | "SIG02";

class Step {
    readonly type: TypeId;
    readonly finish: boolean;

    constructor(type: TypeId, finish: boolean) {
        this.type = type;
        this.finish = finish;
    }
}

function mapped(cache: PairIndex, scope: uint32, type: TypeId): TypeId {
    const row = cache.lookup(scope, type.index());
    if (row === null) throw new Error("Unresolved substitution child");
    return new TypeId(row);
}

function children(types: Types, type: TypeId): uint32 {
    switch (types.kind(type)) {
        case "Callable": return types.parameterCount(type);
        case "Union": return types.alternativeCount(type);
        case "Nominal": return types.argumentCount(type);
        default: throw new Error("Expected composite type");
    }
}

function childAt(types: Types, type: TypeId, slot: uint32): TypeId {
    switch (types.kind(type)) {
        case "Callable": return types.parameterType(type, slot);
        case "Union": return types.alternative(type, slot);
        case "Nominal": return types.argument(type, slot);
        default: throw new Error("Expected composite type");
    }
}

function rebuild(types: mut<Types>, type: TypeId, scope: uint32, cache: PairIndex, items: mut<TypeList>,
    reports: mut<Reports>, site: Span): TypeId | null {
    items.clear();
    const callable = types.kind(type) === "Callable";
    const width = children(types, type);
    for (let index: uint32 = 0; index < width; index += 1) {
        const child = childAt(types, type, index);
        items.append(mapped(cache, scope, child));
    }
    if (types.kind(type) === "Nominal") return types.nominal(types.nominalOwner(type), items);
    if (!callable) return types.union(items, reports, site);
    return types.callable(items, mapped(cache, scope, types.resultType(type)));
}

export class Substitutions {
    private environments = new PairIndex();
    private cache = new PairIndex();
    private items = new TypeList();

    private required = new PairIndex();
    private reasons = new List<ValuePosition>();

    value(this: mut<Substitutions>, types: Types, type: TypeId, reason: ValuePosition,
        reports: mut<Reports>, site: Span): boolean {
        const kind = types.kind(type);
        if (kind === "Void") {
            reports.report(Finding.simple(reason, site));
            return false;
        }
        if (kind === "Variable") {
            const variable = types.variable(type);
            const previous = this.required.insert(variable.declaration.index(), variable.position, this.reasons.count());
            if (previous === null) this.reasons.append(reason);
        }
        return true;
    }

    private environment(this: mut<Substitutions>, owner: DeclarationId, sequence: uint32): uint32 {
        const next = this.environments.count();
        return this.environments.insert(owner.index(), sequence, next) ?? next;
    }

    renamedDomain(this: mut<Substitutions>, types: mut<Types>, owner: DeclarationId, signature: TypeId,
        representative: DeclarationId, arity: uint32, reports: mut<Reports>, site: Span): uint32 | null {
        const count = types.parameterCount(signature);
        if (arity === 0 || owner.index() === representative.index() || count === 0) return types.domain(signature);
        if (!reports.admitWork("substitution", arity, site)) return null;
        const variables = new TypeList();
        for (let position: uint32 = 0; position < arity; position += 1) {
            variables.append(types.parameter(representative, position));
        }
        const scope = this.environment(owner, types.internSequence(variables));
        const parameters = new TypeList();
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const template = types.parameterType(signature, slot);
            const type = this.image(types, owner, template, variables, scope, reports, site);
            if (type === null) return null;
            parameters.append(type);
        }
        return types.internSequence(parameters);
    }

    apply(this: mut<Substitutions>, types: mut<Types>, owner: DeclarationId, template: TypeId,
        actuals: TypeList, reports: mut<Reports>, site: Span): TypeId | null {
        if (!reports.admitWork("substitution", actuals.count(), site)) return null;
        for (let slot: uint32 = 0; slot < actuals.count(); slot += 1) {
            const index = this.required.lookup(owner.index(), slot);
            if (index !== null && !this.value(types, actuals.at(slot), this.reasons.at(index), reports, site)) return null;
        }
        const scope = this.environment(owner, types.internSequence(actuals));
        return this.image(types, owner, template, actuals, scope, reports, site);
    }

    private image(this: mut<Substitutions>, types: mut<Types>, owner: DeclarationId, template: TypeId,
        actuals: TypeList, scope: uint32, reports: mut<Reports>, site: Span): TypeId | null {
        if (!reports.admitWork("substitution", 1, site)) return null;
        const previous = this.cache.lookup(scope, template.index());
        if (previous !== null) return new TypeId(previous);
        const pending = new List<Step>();
        pending.append(new Step(template, false));
        while (pending.count() !== 0) {
            const step = pending.pop();
            const type = step.type;
            if (this.cache.lookup(scope, type.index()) !== null) continue;
            const kind = types.kind(type);
            if (step.finish) {
                const result = rebuild(types, type, scope, this.cache, this.items, reports, site);
                if (result === null) return null;
                this.cache.insert(scope, type.index(), result.index());
            } else if (kind === "Callable" || kind === "Union" || kind === "Nominal") {
                const callable = kind === "Callable";
                const width = children(types, type);
                if (!reports.admitWork("substitution", width, site)) return null;
                if (callable && !reports.admitWork("substitution", 1, site)) return null;
                pending.append(new Step(type, true));
                if (callable) pending.append(new Step(types.resultType(type), false));
                for (let end = width; end > 0; end -= 1) {
                    const child = childAt(types, type, end - 1);
                    pending.append(new Step(child, false));
                }
            } else if (kind === "Variable") {
                const variable = types.variable(type);
                const image = variable.declaration.index() === owner.index() ? actuals.at(variable.position) : type;
                this.cache.insert(scope, type.index(), image.index());
            } else {
                this.cache.insert(scope, type.index(), type.index());
            }
        }
        return mapped(this.cache, scope, template);
    }
}
