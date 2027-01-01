/** [lld]
 * Data and work: Plain code, expected value, actual value, difference, name, decorator, unsupported syntax, missing
 *   member, fault, or advice: what to write in this case, with the expected and the actual value if the code has them.
 *   `Term` is a type or a token there: the word of its kind for programs, and how the source writes it
 * Excludes: unrelated optional fields
 */

import { design } from "../design.js";
import type { ActualText, EvaluationFault, SourceCode, ExpectedText, Production } from "../platform/vocabulary.js";
import { type owned, type ImplicitlyCopyable, type uint32 } from "../platform/core.js";

export class DiagnosticCode implements ImplicitlyCopyable {
    readonly name: SourceCode;
    readonly priority: uint32;

    constructor(name: SourceCode, priority: uint32) {
        this.name = name;
        this.priority = priority;
    }
}

export class Code<Data> implements ImplicitlyCopyable {
    readonly diagnostic: DiagnosticCode;

    constructor(name: SourceCode, priority: uint32) {
        this.diagnostic = new DiagnosticCode(name, priority);
    }
}

export class Term implements ImplicitlyCopyable {
    readonly word: string;
    readonly text: string;

    constructor(word: owned<string>, text: owned<string>) {
        design();
    }
}

export type Actual = ActualText | uint32 | Term;
export type Expected = ExpectedText | uint32 | Term;

export class Reference implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;
    readonly spelling: string;

    constructor(code: DiagnosticCode, spelling: owned<string>) {
        design();
    }
}

export class ExpectedName implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;
    readonly expected: Expected;
    readonly spelling: string;

    constructor(code: DiagnosticCode, expected: Expected, spelling: owned<string>) {
        design();
    }
}

export class Wanted implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;
    readonly expected: Expected;

    constructor(code: DiagnosticCode, expected: Expected) {
        design();
    }
}

export class Difference implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;
    readonly expected: Expected;
    readonly actual: Actual;

    constructor(code: DiagnosticCode, expected: owned<Expected>, actual: owned<Actual>) {
        design();
    }
}

export class FaultReport implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;
    readonly fault: EvaluationFault;
    readonly message: string;

    constructor(code: DiagnosticCode, fault: EvaluationFault, text: string) {
        design();
    }
}

export class Decorator implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;
    readonly spelling: string;

    constructor(code: DiagnosticCode, spelling: owned<string>) {
        design();
    }
}

export class Unavailable implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;
    readonly spelling: string;
    readonly reason: string | null;

    constructor(code: DiagnosticCode, spelling: owned<string>, reason: owned<string | null>) {
        design();
    }
}

export class Advice implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;
    readonly expected: Expected | null;
    readonly actual: Actual | null;
    readonly reason: string;

    constructor(code: DiagnosticCode, expected: Expected | null, actual: Actual | null, reason: owned<string>) {
        design();
    }
}

export class Unsupported implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;
    readonly production: Production;
    readonly actual: Actual;
    readonly reason: string | null;

    constructor(code: DiagnosticCode, production: Production, actual: Actual, reason: owned<string | null>) {
        design();
    }
}

export class Missing implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;
    readonly spelling: string;
    readonly receiver: Term | null;
    readonly reason: string | null;

    constructor(code: DiagnosticCode, spelling: owned<string>, receiver: Term | null, reason: owned<string | null>) {
        design();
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

export function diagnosticCode(detail: Detail): DiagnosticCode {
    design();
}

export function expectedValue(detail: Detail): ExpectedText | uint32 | null {
    design();
}

export function actualValue(detail: Detail): ActualText | uint32 | null {
    design();
}

export function expectedSource(detail: Detail): string | null {
    design();
}

export function actualSource(detail: Detail): string | null {
    design();
}

export function productionName(detail: Detail): Production | null {
    design();
}

export function suppliedReason(detail: Detail): string | null {
    design();
}

export function writtenName(detail: Detail): string | null {
    design();
}
