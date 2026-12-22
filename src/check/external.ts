import { chargeCandidate } from "../model/charges.js";
import { issueUNSAFE03 } from "../model/codes.js";
import { numeric } from "../model/type-kinds.js";
import { formArrow, formCall } from "../syntax/forms.js";
import type { ScalarFacts } from "../evaluate/constants.js";
import type { NodeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import { compareWide, negateWide, shiftLeftWide, signedWide, wideInteger, wideWord } from "../platform/wide.js";
import type { Syntax } from "../syntax/tree.js";
import type { Headers } from "../signatures/headers.js";
import { widthOf } from "../types/numbers.js";
import type { BodyBuilder } from "./contexts.js";
import type { NamedFunction } from "./operations.js";

export function inlineOperand(syntax: Syntax, call: NodeId): NodeId | null {
    if (syntax.argumentCount(call) !== 1 || syntax.typeArguments(call) !== null) return null;
    const arrow = syntax.ungroup(syntax.argument(call, 0));
    if (!syntax.kind(arrow).same(formArrow) || syntax.parameterCount(arrow) !== 0 || syntax.arrowResult(arrow) !== null) return null;
    const body = syntax.arrowBody(arrow);
    return syntax.kind(syntax.ungroup(body)).same(formCall) ? body : null;
}

export function checkConditions(syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, facts: mut<ScalarFacts>,
    site: NodeId, target: NamedFunction, reports: mut<Reports>): boolean {
    const contract = syntax.external(headers.external.selected(syntax, target.declaration));
    if (!contract.unsafe()) return true;
    const count = contract.parameterCount();
    if (!reports.admitWork(chargeCandidate, count, syntax.span(site))) return false;
    for (let index: uint32 = 0; index < count; index += 1) {
        if (contract.parameter(index).condition() !== "ExcludeSignedMinimum") continue;
        const input = syntax.argument(site, index);
        const fact = facts.operand(syntax, builder, headers, input, reports);
        if (fact === null) return false;
        const operand = fact.number();
        if (operand === null) continue;
        const domain = numeric(headers.types().kind(headers.types().parameterType(target.type, index)));
        if (domain === null) {
            throw new Error("Expected signed input");
        }
        const width = widthOf(domain);
        const actual = signedWide(wideInteger(operand.bits), width);
        if (compareWide(actual, negateWide(shiftLeftWide(wideWord(1), width - 1))) === 0) {
            const definition = syntax.definition(target.declaration.index());
            reports.report(Finding.external(issueUNSAFE03, syntax.span(input), syntax.span(syntax.parameter(definition, index))));
            return false;
        }
    }
    return true;
}
