import type { uint32 } from "tsonic/core";
import { move } from "tsonic/core";
import { Charge } from "../../src/diagnostics/charge.js";
import { Reference, type Detail, DiagnosticCode, Difference, ExpectedName, FaultReport, Decorator, Missing, Term, Unsupported,
    Wanted } from "../../src/diagnostics/detail.js";
import { budgetEvaluationSteps } from "../../src/diagnostics/dimensions.js";
import { MadePlaces, MadeTexts } from "../../src/diagnostics/made.js";
import { LimitIssue, Usage } from "../../src/diagnostics/refusal.js";
import { actualSource, actualValue, expectedSource, expectedValue, productionName, suppliedReason, writtenName } from "../../src/diagnostics/detail.js";
import { requestWidth } from "../../src/platform/input.js";
import { appendRow, createList } from "../../src/platform/list.js";
import { Check } from "../../src/public/check.js";
import { Catalog, Extents } from "../../src/source/catalog.js";
import { ModuleKey } from "../../src/source/project.js";
import { Span } from "../../src/source/span.js";

function span(module: string, start: uint32): Span { return new Span(new ModuleKey("app", module, 0), start, start + 1); }

// A constant of `inner` needs one of `middle`, and that is needed by one of `outer`.
export function nested(): Check {
    let requests = createList<Span>();
    appendRow(requests, span("outer", 10));
    appendRow(requests, span("middle", 20));
    const texts = new MadeTexts();
    const catalog = new Catalog();
    const made = new MadePlaces(texts);
    const places = new Extents(catalog);
    const charge = Charge.evaluation(span("inner", 30), move(requests), 2).shown(null, made, places);
    return Check.limited(LimitIssue.budget(new Usage(budgetEvaluationSteps, 7, 8), requestWidth(4), move(charge)));
}

export class Facts {
    readonly spelling: string | null;
    readonly production: string | null;
    readonly expected: string | uint32 | null;
    readonly actual: string | uint32 | null;
    readonly expectedSource: string | null;
    readonly actualSource: string | null;
    readonly reason: string | null;

    constructor(detail: Detail) {
        this.spelling = writtenName(detail);
        this.production = productionName(detail);
        this.expected = expectedValue(detail);
        this.actual = actualValue(detail);
        this.expectedSource = expectedSource(detail);
        this.actualSource = actualSource(detail);
        this.reason = suppliedReason(detail);
    }
}

const code = new DiagnosticCode("CODE", 1);

export function plain(): Facts { return new Facts(code); }
export function reference(): Facts { return new Facts(new Reference(code, "name")); }
export function expectedName(): Facts { return new Facts(new ExpectedName(code, "wanted", "name")); }
export function wanted(): Facts { return new Facts(new Wanted(code, 3)); }
export function difference(): Facts { return new Facts(new Difference(code, 1, "found")); }
export function fault(): Facts { return new Facts(new FaultReport(code, "Overflow", "The result does not fit the type")); }
export function decorator(): Facts { return new Facts(new Decorator(code, "mark")); }
export function unsupported(): Facts { return new Facts(new Unsupported(code, "Statement", new Term("Word", "enum"), "Use a union")); }
export function types(): Facts { return new Facts(new Difference(code, new Term("List", "int32[]"), new Term("Nominal", "Metres"))); }
export function missing(): Facts { return new Facts(new Missing(code, "add", new Term("Array", "string[1]"), null)); }
