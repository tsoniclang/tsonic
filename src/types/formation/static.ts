import { appendText, createText, finishText } from "../../platform/unicode.js";
import { is, type mut } from "../../platform/core.js";
import { issueCONST03, issueKIND03 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";
import { Calculation } from "../domains/arithmetic.js";
import { floating, numeric } from "../domains/domains.js";
import { whole } from "../domains/integers.js";
import { modeChecked } from "../domains/operators.js";
import { Scalar } from "../domains/value.js";
import { StaticCalculation, Variable, type TypeId } from "../rows/type-rows.js";
import type { Types } from "./formation.js";

// A static input is fitted by value, after the calculation in its own domain.
export function fit(types: mut<Types>, term: TypeId, domain: TypeId | null, site: Span, reports: mut<Reports>): TypeId | null {
    const actual = types.staticDomain(term);
    if (domain !== null && actual !== null && domain.same(actual)) return term;
    const from = actual === null ? null : numeric(types.kind(actual));
    const to = domain === null ? null : numeric(types.kind(domain));
    if (from === null || to === null || floating(from) || floating(to)) {
        reports.report(Finding.plain(issueKIND03, site, null));
        return null;
    }
    const shape = types.at(term).shape;
    if (domain !== null && is<Variable>(shape)) return types.converted(term, shape, domain);
    if (domain !== null && is<StaticCalculation>(shape)) {
        return shape.parameter === null ? types.computation(shape.declaration, shape.site, domain)
            : types.converted(term, shape.parameter, domain);
    }
    if (types.open(term)) {
        reports.report(Finding.plain(issueKIND03, site, null));
        return null;
    }
    const value = types.staticValue(term);
    let arithmetic = new Calculation();
    const bits = arithmetic.convert(value.bits, from, to, modeChecked);
    if (bits !== null) return types.constant(Scalar.number(to, bits));
    let text = createText();
    appendText(text, whole(value.bits, from));
    appendText(text, " does not fit ");
    appendText(text, to.name());
    appendText(text, ".");
    reports.report(Finding.hinted(issueCONST03, site, null, finishText(text)));
    return null;
}
