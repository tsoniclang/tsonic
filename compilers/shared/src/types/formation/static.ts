import type { NumericDomain } from "../../names/declarations/standard.js";
import { appendText, createText, finishText } from "../../platform/unicode.js";
import { is, type ImplicitlyCopyable, type mut } from "../../platform/core.js";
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

export class FitSite implements ImplicitlyCopyable {
    readonly written: Span | null;
    readonly related: Span;

    constructor(written: Span | null, related: Span) {
        this.written = written;
        this.related = related;
    }
}

function integral(types: Types, id: TypeId | null): NumericDomain | null {
    const domain = id === null ? null : numeric(types.kind(id));
    return domain === null || floating(domain) ? null : domain;
}

export function compatibleDomain(types: Types, actual: TypeId | null, expected: TypeId | null): boolean {
    return (
        actual !== null &&
        expected !== null &&
        (actual.same(expected) || (integral(types, actual) !== null && integral(types, expected) !== null))
    );
}

// A static input is fitted by value, after the calculation in its own domain.
export function fit(
    types: mut<Types>,
    term: TypeId,
    domain: TypeId | null,
    site: Span | FitSite,
    reports: mut<Reports>,
): TypeId | null {
    const origin = is<FitSite>(site) ? site.written : site;
    const written = is<FitSite>(site) ? (origin ?? site.related) : site;
    const related = is<FitSite>(site) && origin !== null ? site.related : null;
    const actual = types.staticDomain(term);
    if (domain !== null && actual !== null && domain.same(actual)) {
        return term;
    }
    const from = integral(types, actual);
    const to = integral(types, domain);
    if (from === null || to === null) {
        reports.report(Finding.plain(issueKIND03, written, related));
        return null;
    }
    if (domain !== null && !is<StaticValue>(types.at(term).shape)) {
        let operands = new IdList<TypeRow>();
        operands.append(term);
        const range = types.list(operands);
        const operation = new NumericConversion(from, to, modeExact);
        const result = types.computation(new StaticCalculation(operation, range, domain));
        if (origin !== null && types.open(result)) {
            types.calculations.recordFit(result, origin);
        }
        return result;
    }
    const value = types.staticValue(term);
    if (is<string>(value)) {
        reports.report(Finding.plain(issueKIND03, written, related));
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
    reports.report(Finding.hinted(issueCONST03, written, related, finishText(text)));
    return null;
}
