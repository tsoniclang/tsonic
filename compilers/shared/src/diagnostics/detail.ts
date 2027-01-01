import type { ActualText, EvaluationFault, SourceCode, ExpectedText, Production } from "../platform/vocabulary.js";
import { move, type owned, is, type ImplicitlyCopyable, type uint32 } from "../platform/core.js";
import { scalarAt, unitLength } from "../platform/strings.js";
import { unitWidth } from "../platform/text.js";
import { appendScalar, appendText, createText, finishText } from "../platform/unicode.js";

// Priority is the public tie-breaker for findings with the same primary span.
// It is independent of spelling and never decides which data a finding carries.
export class DiagnosticCode implements ImplicitlyCopyable {
    readonly name: SourceCode;
    readonly priority: uint32;

    constructor(name: SourceCode, priority: uint32) {
        this.name = name;
        this.priority = priority;
    }
}

// Only findings that need additional data use a parameterized code.
export class Code<Data> implements ImplicitlyCopyable {
    readonly diagnostic: DiagnosticCode;

    constructor(name: SourceCode, priority: uint32) {
        this.diagnostic = new DiagnosticCode(name, priority);
    }
}

// A type or a token in a finding: the word that programs compare, and how the source writes it.
export class Term implements ImplicitlyCopyable {
    readonly word: string;
    readonly text: string;

    constructor(word: owned<string>, text: owned<string>) {
        this.word = word;
        this.text = text;
    }
}

export type Actual = ActualText | uint32 | Term;
export type Expected = ExpectedText | uint32 | Term;

export class Reference implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;
    readonly spelling: string;

    constructor(code: DiagnosticCode, spelling: owned<string>) {
        this.code = code;
        this.spelling = spelling;
    }
}

export class ExpectedName implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;
    readonly expected: Expected;
    readonly spelling: string;

    constructor(code: DiagnosticCode, expected: Expected, spelling: owned<string>) {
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

    constructor(code: DiagnosticCode, expected: owned<Expected>, actual: owned<Actual>) {
        this.code = code;
        this.expected = move(expected);
        this.actual = move(actual);
    }
}

// A program can build a long message. Only read as far as the end of the part we show.
function messageOf(text: string): string {
    if (unitLength(text) <= 120) {
        return text;
    }
    let offset: uint32 = 0;
    let prefix = createText();
    for (let count: uint32 = 0; count < 120; count += 1) {
        const scalar = scalarAt(text, offset);
        if (scalar === null) {
            return text;
        }
        appendScalar(prefix, scalar);
        offset += unitWidth(scalar);
    }
    if (scalarAt(text, offset) === null) {
        return text;
    }
    appendText(prefix, "…");
    return finishText(prefix);
}

export class FaultReport implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;
    readonly fault: EvaluationFault;
    readonly message: string;

    constructor(code: DiagnosticCode, fault: EvaluationFault, text: string) {
        this.code = code;
        this.fault = fault;
        this.message = messageOf(text);
    }
}

export class Decorator implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;
    readonly spelling: string;

    constructor(code: DiagnosticCode, spelling: owned<string>) {
        this.code = code;
        this.spelling = spelling;
    }
}

// A name that nothing supplies, with the reason of the caller if there is one.
export class Unavailable implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;
    readonly spelling: string;
    readonly reason: string | null;

    constructor(code: DiagnosticCode, spelling: owned<string>, reason: owned<string | null>) {
        this.code = code;
        this.spelling = spelling;
        this.reason = reason;
    }
}

// What to write in this case. The code alone does not say it.
export class Advice implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;
    readonly expected: Expected | null;
    readonly actual: Actual | null;
    readonly reason: string;

    constructor(code: DiagnosticCode, expected: Expected | null, actual: Actual | null, reason: owned<string>) {
        this.code = code;
        this.expected = expected;
        this.actual = actual;
        this.reason = reason;
    }
}

export class Unsupported implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;
    readonly production: Production;
    readonly actual: Actual;
    readonly reason: string | null;

    constructor(code: DiagnosticCode, production: Production, actual: Actual, reason: owned<string | null>) {
        this.code = code;
        this.production = production;
        this.actual = actual;
        this.reason = reason;
    }
}

// A member that a value of this type does not have. Without a type the name stands behind a name.
export class Missing implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;
    readonly spelling: string;
    readonly receiver: Term | null;
    readonly reason: string | null;

    constructor(code: DiagnosticCode, spelling: owned<string>, receiver: Term | null, reason: owned<string | null>) {
        this.code = code;
        this.spelling = spelling;
        this.receiver = receiver;
        this.reason = reason;
    }
}

export type Detail =
    | DiagnosticCode
    | Reference
    | ExpectedName
    | Wanted
    | Difference
    | FaultReport
    | Decorator
    | Unavailable
    | Advice
    | Unsupported
    | Missing;

function unsupportedCode(failure: Unsupported): DiagnosticCode {
    return failure.code;
}

export function diagnosticCode(detail: Detail): DiagnosticCode {
    if (is<DiagnosticCode>(detail)) {
        return detail;
    }
    if (is<Reference>(detail)) {
        return detail.code;
    }
    if (is<ExpectedName>(detail)) {
        return detail.code;
    }
    if (is<Wanted>(detail)) {
        return detail.code;
    }
    if (is<Difference>(detail)) {
        return detail.code;
    }
    if (is<FaultReport>(detail)) {
        return detail.code;
    }
    if (is<Decorator>(detail)) {
        return detail.code;
    }
    if (is<Unavailable>(detail)) {
        return detail.code;
    }
    if (is<Advice>(detail)) {
        return detail.code;
    }
    if (is<Missing>(detail)) {
        return detail.code;
    }
    return unsupportedCode(detail);
}

function expectation(detail: Detail): Expected | null {
    if (is<Wanted>(detail)) {
        return detail.expected;
    }
    if (is<ExpectedName>(detail)) {
        return detail.expected;
    }
    if (is<Difference>(detail)) {
        return detail.expected;
    }
    if (is<Advice>(detail)) {
        return detail.expected;
    }
    return null;
}

function finding(detail: Detail): Actual | null {
    if (is<Missing>(detail)) {
        return detail.receiver;
    }
    if (is<Difference>(detail)) {
        return detail.actual;
    }
    if (is<Advice>(detail)) {
        return detail.actual;
    }
    if (is<Unsupported>(detail)) {
        return detail.actual;
    }
    if (is<FaultReport>(detail)) {
        return detail.fault;
    }
    return null;
}

export function expectedValue(detail: Detail): ExpectedText | uint32 | null {
    const value = expectation(detail);
    return is<Term>(value) ? value.word : value;
}

export function actualValue(detail: Detail): ActualText | uint32 | null {
    const value = finding(detail);
    return is<Term>(value) ? value.word : value;
}

// How the source writes the values. Null for a value that is not in it.
export function expectedSource(detail: Detail): string | null {
    const value = expectation(detail);
    return is<Term>(value) ? value.text : null;
}

export function actualSource(detail: Detail): string | null {
    const value = finding(detail);
    return is<Term>(value) ? value.text : null;
}

export function productionName(detail: Detail): Production | null {
    if (is<Decorator>(detail)) {
        return "Decorator";
    }
    if (is<Unsupported>(detail)) {
        return detail.production;
    }
    return null;
}

export function suppliedReason(detail: Detail): string | null {
    if (is<FaultReport>(detail)) {
        return detail.message;
    }
    if (is<Advice>(detail)) {
        return detail.reason;
    }
    if (is<Unsupported>(detail)) {
        return detail.reason;
    }
    if (is<Missing>(detail)) {
        return detail.reason;
    }
    return is<Unavailable>(detail) ? detail.reason : null;
}

export function writtenName(detail: Detail): string | null {
    if (is<Reference>(detail)) {
        return detail.spelling;
    }
    if (is<Unavailable>(detail)) {
        return detail.spelling;
    }
    if (is<ExpectedName>(detail)) {
        return detail.spelling;
    }
    if (is<Missing>(detail)) {
        return detail.spelling;
    }
    if (is<Decorator>(detail)) {
        return detail.spelling;
    }
    return null;
}
