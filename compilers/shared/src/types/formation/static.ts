import { appendText, createText, finishText } from "../../platform/unicode.js";
import { is, type mut } from "../../platform/core.js";
import { issueCONST03, issueKIND03 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";
import { modeExact, NumericConversion } from "../domains/operators.js";
import { IdList } from "../../base/identity/list.js";
import { fitInteger } from "../domains/arithmetic.js";
import { floating, numeric } from "../domains/domains.js";
import { whole } from "../domains/integers.js";
import { Scalar } from "../domains/value.js";
import { StaticCalculation, StaticValue, type TypeId, type TypeRow } from "../rows/type-rows.js";
import type { Types } from "./formation.js";

// A static input is fitted by value, after the calculation in its own domain.
export function fit(
    types: mut<Types>,
    term: TypeId,
    domain: TypeId | null,
    site: Span,
    reports: mut<Reports>,
): TypeId | null {
    const actual = types.staticDomain(term);
    if (domain !== null && actual !== null && domain.same(actual)) {
        return term;
    }
    const from = actual === null ? null : numeric(types.kind(actual));
    const to = domain === null ? null : numeric(types.kind(domain));
    if (from === null || to === null || floating(from) || floating(to)) {
        reports.report(Finding.plain(issueKIND03, site, null));
        return null;
    }
    if (domain !== null && !is<StaticValue>(types.at(term).shape)) {
        let operands = new IdList<TypeRow>();
        operands.append(term);
        const range = types.list(operands);
        const operation = new NumericConversion(from, to, modeExact);
        return types.computation(new StaticCalculation(operation, range, domain));
    }
    const value = types.staticValue(term);
    if (is<string>(value)) {
        reports.report(Finding.plain(issueKIND03, site, null));
        return null;
    }
    const bits = fitInteger(value.bits, from, to);
    if (bits !== null) {
        return types.constant(Scalar.number(to, bits));
    }
    let text = createText();
    appendText(text, whole(value.bits, from));
    appendText(text, " does not fit ");
    appendText(text, to.name());
    appendText(text, ".");
    reports.report(Finding.hinted(issueCONST03, site, null, finishText(text)));
    return null;
}
