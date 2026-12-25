import { nameId, type DeclarationId } from "../../names/declarations/declaration.js";
import { is, Error, move, type mut, type uint32 } from "../../platform/core.js";
import { Constructor, Routine } from "../../syntax/nodes/declaration.js";
import { typeParameterCount } from "../../names/bindings/inputs.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import { issueAST05, issueBIND01, issueOP02, issueOP03 } from "../../diagnostics/codes.js";
import { kindNominal } from "../../types/domains/domains.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Types } from "../../types/formation/formation.js";
import { Renaming } from "../../types/relations/substitution.js";
import { SignatureFormation } from "../types/annotations.js";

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

const quotedOnly = "A call cannot choose between functions that differ only in an ast parameter.";

export function checkOverloads(bindings: Bindings, types: mut<Types>, formation: mut<SignatureFormation>,
    reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    let families = new PairIndex();
    let sizes = new PairIndex();
    let signatures = new PairIndex();
    let operators = new PairIndex();
    let members = new PairIndex();
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const id = bindings.declarationAt(position);
        const definition = bindings.definition(id);
        const kind = syntax.production(definition);
        if (!is<Routine>(kind) && !is<Constructor>(kind)) continue;
        const operator = is<Routine>(kind) ? bindings.operatorMethod(id) : null;
        const member = operator === null && bindings.parent(id) !== null;
        if (member && bindings.siblings(id).count() === 1) continue;
        const callable = formation.annotations.get(definition);
        if (callable === null) continue;
        const name = bindings.nameNode(id);
        const arity = typeParameterCount(syntax, definition);
        if (operator !== null && !validSlot(bindings, types, id, callable, reports)) return false;
        const shape = formation.work().kinds.shape(id);
        const prior = member ? members.insert(bindings.siblings(id).first.position, shape, position)
            : operator === null ? families.insert(nameId(syntax, name).position, shape, position)
            : operators.insert(operator.family.first.position, shape, position);
        const shaped = prior ?? position;
        // An `ast` parameter counts in a call, so functions with other numbers of parameters are different.
        const quoted = bindings.quotedCount(id);
        const written = types.parameterCount(callable) + quoted;
        const group = sizes.insert(shaped, written, position) ?? position;
        const rename = new Renaming(id, bindings.declarationAt(group), arity);
        const domain = formation.substitutions.renamedDomain(types, rename, callable, reports, syntax.span(name));
        if (domain === null) return false;
        const previous = signatures.insert(group, domain, position);
        if (previous !== null) {
            const first = bindings.nameNode(bindings.declarationAt(previous));
            const finding = quoted === 0 ? Finding.plain(issueBIND01, syntax.span(name), syntax.span(first))
                : Finding.hinted(issueAST05, syntax.span(name), syntax.span(first), quotedOnly);
            if (!reports.report(move(finding))) return false;
        }
    }
    return true;
}
