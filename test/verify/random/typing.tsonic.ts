import { Reports } from "../../../src/diagnostics/reports.js";
import { Closure } from "../../../src/names/bindings/closure.js";
import { type Bindings, bindProject } from "../../../src/names/resolution/scopes.js";
import { Error, is, move, type mut, type owned, type uint32 } from "../../../src/platform/core.js";
import type { InputBytes } from "../../../src/platform/input.js";
import { resolveHeaders } from "../../../src/signatures/headers/headers.js";
import { ArrowBodies, checkBody } from "../../../src/typing/bodies/check.js";
import { Unresolved } from "../../../src/typing/rows/returned.js";
import { Context, preparePrimitives, Unit } from "../../../src/typing/context/context.js";
import { Trials } from "../../../src/typing/context/trials.js";
import { SourceProject, type Progress } from "../../../src/project/project.js";
import { ModuleKey } from "../../../src/source/project.js";
import { SourceLimits, AnalysisLimits, EvaluationLimits } from "../../../src/source/limits.js";

// Inspect the last routine so preceding declarations are available to calls.
function check(bindings: Bindings, reports: mut<Reports>): string {
    let tasks = resolveHeaders(bindings, reports);
    if (tasks === null || reports.stopped()) throw new Error("Stopped at signatures");
    if (reports.hasErrors()) return reports.latestCode().name;
    preparePrimitives(tasks.editTypes());
    if (!tasks.finishDomains(bindings, reports) || !tasks.finishStorage(bindings, reports)) {
        throw new Error("Header publication failed");
    }
    let headers = tasks.publish(reports);
    const declaration = bindings.declarationAt(bindings.count() - 1);
    const result = headers.bodyResult(declaration);
    if (result === null) throw new Error("No result");
    const arrows = new ArrowBodies();
    let trials = new Trials();
    let context = new Context(bindings, headers, arrows, trials, new Unit(declaration, null, result));
    const body = checkBody(context, reports);
    if (reports.hasErrors()) return reports.latestCode().name;
    if (body === null || is<Unresolved>(body)) throw new Error("Stopped during typing");
    return "ok";
}

class Input {
    readonly bindings: Bindings;
    reports: Reports;

    constructor(bindings: owned<Bindings>, reports: owned<Reports>) {
        this.bindings = move(bindings);
        this.reports = move(reports);
    }
}

function readSource(bytes: owned<InputBytes>): Input {
    let project = new SourceProject(false);
    project.input.limit().source = new SourceLimits(1, 0xffff_ffff, 1000000, 1000);
    project.input.limit().analysis = new AnalysisLimits(128, 100000000, 1000);
    project.input.limit().evaluation = new EvaluationLimits(10000, 128, 100000);
    project.input.module(new ModuleKey("app", "entry.ts", 0), move(bytes), false);
    project.input.root(new ModuleKey("app", "entry.ts", 0));
    const progress = project.finish();
    if (progress === null) throw new Error("Finished project");
    return bindInput(move(progress));
}

function bindInput(progress: owned<Progress>): Input {
    let reports = move(progress.reports);
    progress.reports = null;
    if (reports === null) throw new Error("Admission failed");
    let closure = new Closure();
    const items = progress.collection.admitted.take();
    const syntax = progress.collection.discovery.close(progress.collection.admitted.catalog,
        progress.collection.admitted.paths, closure, move(items), reports);
    if (syntax === null) throw new Error("Discovery failed");
    const bindings = bindProject(move(syntax), closure, reports);
    if (bindings === null) throw new Error("Binding failed");
    return new Input(move(bindings), move(reports));
}

export function diagnosis(bytes: owned<InputBytes>, start: uint32, end: uint32): string {
    let source = readSource(move(bytes));
    if (source.reports.hasErrors()) return source.reports.latestCode().name;
    const code = check(source.bindings, source.reports);
    if (source.reports.hasErrors() && end !== 0) {
        const span = source.reports.spanAt(source.reports.findingCount() - 1);
        if (span.start() !== start || span.end() !== end) return "wrong site";
    }
    return code;
}
