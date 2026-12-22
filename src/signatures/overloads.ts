import { nameId, type DeclarationId } from "../names/declaration.js";
import { is, Error, type mut, type uint32 } from "../platform/core.js";
import { routineStaticMethod, routineFunction, routineExternalFunction } from "../syntax/declaration-roles.js";
import { Routine } from "../syntax/declaration.js";
import { typeParameterCount } from "../names/inputs.js";
import { type TypeId } from "../types/type-rows.js";
import { issueBIND01, issueOP02, issueOP03 } from "../diagnostics/codes.js";
import { kindNominal } from "../types/domains.js";
import type { Bindings } from "../names/scopes.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { PairIndex } from "../base/pair-index.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { Types } from "../types/formation.js";
import { Renaming } from "../types/substitution.js";
import { SignatureFormation } from "./annotations.js";

function validSlot(bindings: Bindings, types: Types, method: DeclarationId, signature: TypeId,
    reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    const definition = bindings.definition(method);
    const owner = bindings.parent(method);
    if (owner === null) throw new Error("Operator outside a class");
    const name = syntax.span(bindings.nameNode(method));
    const containing = syntax.span(bindings.nameNode(owner));
    const routine = syntax.production(definition);
    if (!is<Routine>(routine)) throw new Error("Expected operator method");
    if (routine.modifiers.restricted || types.parameterCount(signature) !== 2 || types.hasNonReadInput(signature)) {
        return reports.report(Finding.plain(issueOP02, name, containing));
    }
    for (let slot: uint32 = 0; slot < 2; slot += 1) {
        const type = types.parameterType(signature, slot);
        if (types.kind(type).same(kindNominal) && types.nominalOwner(type).position === owner.position) return true;
    }
    return reports.report(Finding.plain(issueOP03, name, containing));
}

export function checkOverloads(bindings: Bindings, types: mut<Types>, formation: mut<SignatureFormation>,
    domains: mut<Uint32Vector>, reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    let families = new PairIndex();
    let signatures = new PairIndex();
    let operators = new PairIndex();
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const id = bindings.declarationAt(position);
        const definition = bindings.definition(id);
        const kind = syntax.production(definition);
        if (!is<Routine>(kind)) continue;
        const role = kind.modifiers.role;
        const operator = role.same(routineStaticMethod) ? bindings.operatorMethod(id) : null;
        if (!role.same(routineFunction) && !role.same(routineExternalFunction) && operator === null) continue;
        const callable = formation.annotations.get(definition);
        if (callable === null) continue;
        const name = bindings.nameNode(id);
        const arity = typeParameterCount(syntax, definition);
        if (operator !== null && !validSlot(bindings, types, id, callable, reports)) return false;
        const shape = formation.work().kinds.shape(id);
        const prior = operator === null ? families.insert(nameId(syntax, name).position, shape, position)
            : operators.insert(operator.family.first.position, shape, position);
        const group = prior ?? position;
        const rename = new Renaming(id, bindings.declarationAt(group), arity);
        const domain = formation.editWork().substitutions.renamedDomain(types, rename, callable, reports, syntax.span(name));
        if (domain === null) return false;
        const previous = signatures.insert(group, domain, position);
        if (previous !== null) {
            domains.replace(position, previous);
            const first = bindings.nameNode(bindings.declarationAt(previous));
            if (!reports.report(Finding.plain(issueBIND01, syntax.span(name), syntax.span(first)))) return false;
        }
    }
    return true;
}
