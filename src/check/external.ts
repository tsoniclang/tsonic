import type { ScalarFacts } from "../evaluate/constants.js";
import type { NodeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import { compareWide, negateWide, shiftLeftWide, signedWide, wideInteger, wideWord } from "../platform/wide.js";
import type { Syntax } from "../syntax/tree.js";
import type { Headers } from "../signatures/headers.js";
import { numeric } from "../types/formation.js";
import { widthOf } from "../types/numbers.js";
import type { BodyBuilder } from "./contexts.js";
import type { ExternalCall } from "./operations.js";

export function inlineOperand(syntax: Syntax, call: NodeId): NodeId | null {
    if (syntax.argumentCount(call) !== 1 || syntax.typeArguments(call) !== null) return null;
    const arrow = syntax.ungroup(syntax.argument(call, 0));
    if (syntax.kind(arrow) !== "Arrow" || syntax.parameterCount(arrow) !== 0 || syntax.arrowResult(arrow) !== null) return null;
    const body = syntax.arrowBody(arrow);
    return syntax.kind(syntax.ungroup(body)) === "Call" ? body : null;
}

export function checkConditions(syntax: Syntax, builder: BodyBuilder, headers: Headers, facts: mut<ScalarFacts>,
    site: NodeId, action: ExternalCall, reports: mut<Reports>): boolean {
    const contract = headers.external.selected(syntax, action.target.declaration);
    if (!contract.unsafe()) return true;
    const types = headers.types();
    const count = contract.parameterCount();
    if (!reports.admitWork("candidate", count, syntax.span(site))) return false;
    for (let index: uint32 = 0; index < count; index += 1) {
        if (contract.parameter(index).condition() !== "ExcludeSignedMinimum") continue;
        const input = syntax.argument(site, index);
        const operand = facts.query(syntax, builder, types, input, reports, "Operand");
        if (operand === null) return false;
        if (operand === "Dynamic" || operand === "Fault") continue;
        const domain = numeric(types.kind(types.parameterType(action.target.type, index)));
        if (domain === null || operand === true || operand === false || operand === "Absence" || operand.kind !== "Number") {
            throw new Error("Expected signed input");
        }
        const width = widthOf(domain);
        const actual = signedWide(wideInteger(operand.bits), width);
        if (compareWide(actual, negateWide(shiftLeftWide(wideWord(1), width - 1))) === 0) {
            const definition = syntax.definition(action.target.declaration.index());
            reports.report(Finding.external("UNSAFE03", syntax.span(input), syntax.span(syntax.parameter(definition, index))));
            return false;
        }
    }
    return true;
}
