import { IdList } from "../../base/identity/list.js";
import { issueKIND01, issueIMPL02 } from "../../diagnostics/codes.js";
import { chargeConformance } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { typeParameters } from "../../names/bindings/inputs.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, rowAt, rowCount } from "../../platform/list.js";
import { Span } from "../../source/span.js";
import { Contract } from "../../syntax/nodes/declaration.js";
import { TypeParameter } from "../../syntax/nodes/type-syntax.js";
import { contractInterface } from "../../syntax/tokens/declaration-roles.js";
import type { Types } from "../../types/formation/formation.js";
import { consistent, Mapping } from "../../types/relations/matching.js";
import type { Environment } from "../../types/rows/environments.js";
import type { TypeRow } from "../../types/rows/type-rows.js";
import type { Headers } from "../contracts/completed.js";

export function output(bindings: Bindings, owner: DeclarationId, position: uint32): boolean {
    const syntax = bindings.syntax();
    const parameters = typeParameters(syntax, bindings.definition(owner));
    if (parameters === null || position >= syntax.childCount(parameters)) {
        return false;
    }
    const parameter = syntax.production(syntax.child(parameters, position));
    return is<TypeParameter>(parameter) && parameter.output;
}

function mapping(bindings: Bindings, types: mut<Types>, claim: Environment): Mapping {
    let inputs = new IdList<TypeRow>();
    let outputs = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < claim.count; i += 1) {
        const part = types.substitutionArgument(claim, i);
        if (output(bindings, claim.owner, i)) {
            outputs.append(part);
        } else {
            inputs.append(part);
        }
    }
    const keys = types.list(inputs);
    const values = types.list(outputs);
    return new Mapping(keys, values);
}

export function coherent(
    bindings: Bindings,
    headers: mut<Headers>,
    owner: DeclarationId,
    reports: mut<Reports>,
): boolean {
    const syntax = bindings.syntax();
    const definition = bindings.definition(owner);
    const data = syntax.production(definition);
    if (is<Contract>(data) && data.role.same(contractInterface)) {
        return true;
    }
    const params = typeParameters(syntax, definition);
    if (params !== null) {
        for (let i: uint32 = 0; i < syntax.childCount(params); i += 1) {
            if (output(bindings, owner, i)) {
                const site = syntax.span(syntax.child(params, i));
                const marker = new Span(site.key(), site.start(), site.start() + 3);
                if (!reports.report(Finding.plain(issueKIND01, marker, null))) {
                    return false;
                }
            }
        }
    }
    if (!is<Contract>(data)) {
        return true;
    }
    const receiver = headers.typeAt(definition);
    if (receiver === null || headers.claimCount(receiver) < 2) {
        return true;
    }
    let groups = createList<Mapping>();
    for (let i: uint32 = 0; i < headers.claimCount(receiver); i += 1) {
        const claim = headers.claim(receiver, i);
        const here = syntax.span(claim.site);
        const env = claim.environment;
        if (!reports.admitWork(chargeConformance, env.count + 1, here)) {
            return false;
        }
        const next = mapping(bindings, headers.editTypes(), env);
        if (next.outputs.count !== 0) {
            if (!reports.admitWork(chargeConformance, rowCount(groups), here)) {
                return false;
            }
            for (let j: uint32 = 0; j < rowCount(groups); j += 1) {
                const other = headers.claim(receiver, j);
                if (!other.environment.owner.same(env.owner)) {
                    continue;
                }
                const agrees = consistent(headers.editTypes(), rowAt(groups, j), next, here, reports);
                if (agrees === null) {
                    return false;
                }
                if (!agrees) {
                    const previous = syntax.span(other.site);
                    if (!reports.report(Finding.plain(issueIMPL02, here, previous))) {
                        return false;
                    }
                    break;
                }
            }
        }
        appendRow(groups, next);
    }
    return true;
}
