import { legacyArgument, legacyArgumentCount, legacyArrowBody, legacyArrowResult, legacyKind,
    legacyParameter, legacyParameterCount, legacyTypeArguments, legacyUngroup, formArrow, formCall } from "../syntax/legacy.js";
import { chargeCandidate } from "../diagnostics/dimensions.js";
import { issueUNSAFE03 } from "../diagnostics/codes.js";
import { numeric } from "../model/type-kinds.js";
import type { ScalarFacts } from "../evaluate/constants.js";
import { type NodeId } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import { compareWide, negateWide, shiftLeftWide, signedWide, wideInteger, wideWord } from "../platform/wide.js";
import type { Syntax } from "../syntax/tree.js";
import type { Headers } from "../signatures/headers.js";
import { widthOf } from "../types/numbers.js";
import type { BodyBuilder } from "./contexts.js";
import type { NamedFunction } from "./call-actions.js";

export function inlineOperand(syntax: Syntax, call: NodeId): NodeId | null {
    if (legacyArgumentCount(syntax, call) !== 1 || legacyTypeArguments(syntax, call) !== null) return null;
    const arrow = legacyUngroup(syntax, legacyArgument(syntax, call, 0));
    if (!legacyKind(syntax, arrow).same(formArrow) || legacyParameterCount(syntax, arrow) !== 0 || legacyArrowResult(syntax, arrow) !== null) return null;
    const body = legacyArrowBody(syntax, arrow);
    return legacyKind(syntax, legacyUngroup(syntax, body)).same(formCall) ? body : null;
}

export function checkConditions(syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, facts: mut<ScalarFacts>,
    site: NodeId, target: NamedFunction, reports: mut<Reports>): boolean {
    const contract = syntax.external(headers.external.selected(syntax, target.declaration));
    if (!contract.effects.unsafe) return true;
    const count = contract.parameterCount();
    if (!reports.admitWork(chargeCandidate, count, syntax.span(site))) return false;
    for (let index: uint32 = 0; index < count; index += 1) {
        if (!contract.parameter(index).excludesMinimum()) continue;
        const input = legacyArgument(syntax, site, index);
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
            const definition = syntax.definition(target.declaration.position);
            reports.report(Finding.plain(issueUNSAFE03, syntax.span(input), syntax.span(legacyParameter(syntax, definition, index))));
            return false;
        }
    }
    return true;
}
