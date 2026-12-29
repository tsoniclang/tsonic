import type { uint32 } from "tsonic/core";
import { move } from "tsonic/core";
import { Charge } from "../../src/diagnostics/charge.js";
import {
    Reference,
    type Detail,
    DiagnosticCode,
    Difference,
    ExpectedName,
    FaultReport,
    Decorator,
    Missing,
    Term,
    Unsupported,
    Wanted,
} from "../../src/diagnostics/detail.js";
import { issueSYN01, issueSYN02 } from "../../src/diagnostics/codes.js";
import { Counter } from "../../src/diagnostics/counter.js";
import { budgetEvaluationSteps, budgetWork } from "../../src/diagnostics/dimensions.js";
import { Reports } from "../../src/diagnostics/reports.js";
import { Withheld } from "../../src/diagnostics/withheld.js";
import { MadePlaces, MadeTexts } from "../../src/diagnostics/made.js";
import { LimitIssue, Usage } from "../../src/diagnostics/refusal.js";
import {
    actualSource,
    actualValue,
    expectedSource,
    expectedValue,
    productionName,
    suppliedReason,
    writtenName,
} from "../../src/diagnostics/detail.js";
import { requestWidth } from "../../src/platform/input.js";
import { appendRow, createList } from "../../src/platform/list.js";
import { Check } from "../../src/public/check.js";
import { Catalog, Extents } from "../../src/source/catalog.js";
import { AnalysisLimits, EvaluationLimits, ProjectLimits, SourceLimits } from "../../src/source/limits.js";
import { ModuleKey } from "../../src/source/project.js";
import { Span } from "../../src/source/span.js";

function span(module: string, start: uint32): Span {
    return new Span(new ModuleKey("app", module, 0), start, start + 1);
}

function trialReports(ceiling: uint32): Reports {
    const limits = new ProjectLimits(
        new SourceLimits(10, 100, 100, ceiling),
        new AnalysisLimits(128, 100, 100),
        new EvaluationLimits(100, 100, 100),
    );
    return new Reports(limits, new Counter(budgetWork, 100));
}

export function nestedTrial(ceiling: uint32): boolean {
    let reports = trialReports(ceiling);
    const outer = reports.beginTrial();
    reports.lexical(issueSYN01, span("outer", 0));
    const inner = reports.beginTrial();
    reports.lexical(issueSYN02, span("inner", 1));
    return (
        !reports.discardTrial(inner) &&
        !reports.discardTrial(outer) &&
        !reports.hasErrors() &&
        !reports.stopped() &&
        reports.errorCount() === 0
    );
}

export function withdrawn(ceiling: uint32): string {
    let reports = trialReports(ceiling);
    let saved = new Withheld();
    const outer = reports.beginTrial();
    reports.lexical(issueSYN01, span("outer", 0));
    const before = reports.findingCount();
    reports.lexical(issueSYN02, span("inner", 1));
    saved.settle(before, reports);
    reports.discardTrial(outer);
    if (!saved.settle(0, reports)) {
        const limit = move(reports).limit(new Catalog());
        return limit.charge.operation() === "SYN02" && limit.usage.ceiling === 0 ? "limit SYN02" : "wrong limit";
    }
    return reports.hasErrors() ? reports.latestCode().name : "clean";
}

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

export function plain(): Facts {
    return new Facts(code);
}
export function reference(): Facts {
    return new Facts(new Reference(code, "name"));
}
export function expectedName(): Facts {
    return new Facts(new ExpectedName(code, "wanted", "name"));
}
export function wanted(): Facts {
    return new Facts(new Wanted(code, 3));
}
export function difference(): Facts {
    return new Facts(new Difference(code, 1, "found"));
}
export function fault(): Facts {
    return new Facts(new FaultReport(code, "ZeroDivisor", "Division by zero"));
}
export function decorator(): Facts {
    return new Facts(new Decorator(code, "mark"));
}
export function unsupported(): Facts {
    return new Facts(new Unsupported(code, "Statement", new Term("Word", "enum"), "Use a union"));
}
export function types(): Facts {
    return new Facts(new Difference(code, new Term("List", "int32[]"), new Term("Nominal", "Metres")));
}
export function missing(): Facts {
    return new Facts(new Missing(code, "add", new Term("Array", "string[1]"), null));
}
