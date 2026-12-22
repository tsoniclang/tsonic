import type { ActualText, EvaluationFault, ExpectedText, Production, TokenKind } from "../platform/vocabulary.js";
import { is, type ImplicitlyCopyable, type uint32 } from "../platform/core.js";
import { issueBIND05, issueSYN06, type DiagnosticCode } from "./codes.js";

export type Actual = ActualText | uint32;
export type Expected = ExpectedText | uint32;

export class Notice implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;

    constructor(code: DiagnosticCode) {
        this.code = code;
    }
}

export class Reference implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;
    readonly spelling: string;

    constructor(code: DiagnosticCode, spelling: string) {
        this.code = code;
        this.spelling = spelling;
    }
}

export class ExpectedName implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;
    readonly expected: Expected;
    readonly spelling: string;

    constructor(code: DiagnosticCode, expected: Expected, spelling: string) {
        this.code = code;
        this.expected = expected;
        this.spelling = spelling;
    }
}

export class Wanted implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;
    readonly expected: Expected;

    constructor(code: DiagnosticCode, expected: Expected) {
        this.code = code;
        this.expected = expected;
    }
}

export class Difference implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;
    readonly expected: Expected;
    readonly actual: Actual;

    constructor(code: DiagnosticCode, expected: Expected, actual: Actual) {
        this.code = code;
        this.expected = expected;
        this.actual = actual;
    }
}

export class FaultReport implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;
    readonly fault: EvaluationFault;

    constructor(code: DiagnosticCode, fault: EvaluationFault) {
        this.code = code;
        this.fault = fault;
    }
}

export class Decorator implements ImplicitlyCopyable {
    readonly spelling: string;

    constructor(spelling: string) {
        this.spelling = spelling;
    }
}

export class Unsupported implements ImplicitlyCopyable {
    readonly production: Production;
    readonly actual: TokenKind;

    constructor(production: Production, actual: TokenKind) {
        this.production = production;
        this.actual = actual;
    }
}

export type Detail = Notice | Reference | ExpectedName | Wanted | Difference | FaultReport | Decorator | Unsupported;

function unsupportedCode(_failure: Unsupported): DiagnosticCode { return issueSYN06; }

export function diagnosticCode(detail: Detail): DiagnosticCode {
    if (is<Notice>(detail)) return detail.code;
    if (is<Reference>(detail)) return detail.code;
    if (is<ExpectedName>(detail)) return detail.code;
    if (is<Wanted>(detail)) return detail.code;
    if (is<Difference>(detail)) return detail.code;
    if (is<FaultReport>(detail)) return detail.code;
    if (is<Decorator>(detail)) return issueBIND05;
    return unsupportedCode(detail);
}

export function expectedValue(detail: Detail): Expected | null {
    if (is<Wanted>(detail)) return detail.expected;
    if (is<ExpectedName>(detail)) return detail.expected;
    if (is<Difference>(detail)) return detail.expected;
    return null;
}

export function actualValue(detail: Detail): Actual | null {
    if (is<Difference>(detail)) return detail.actual;
    if (is<Unsupported>(detail)) return detail.actual;
    if (is<FaultReport>(detail)) return detail.fault;
    return null;
}

export function productionName(detail: Detail): Production | null {
    if (is<Decorator>(detail)) return "Decorator";
    if (is<Unsupported>(detail)) return detail.production;
    return null;
}

export function writtenName(detail: Detail): string | null {
    if (is<Reference>(detail)) return detail.spelling;
    if (is<ExpectedName>(detail)) return detail.spelling;
    if (is<Decorator>(detail)) return detail.spelling;
    return null;
}
