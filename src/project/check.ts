import { Uint32Vector } from "../base/uint32-vector.js";
import type { Diagnostics } from "../diagnostics/diagnostics.js";
import { InputIssue } from "../diagnostics/input.js";
import type { LimitIssue } from "../diagnostics/refusal.js";
import type { Reports } from "../diagnostics/reports.js";
import { Closure } from "../names/closure.js";
import { bindProject } from "../names/scopes.js";
import { Error, move, type mut, type owned } from "../platform/core.js";
import { compile } from "../program/compile.js";
import { Roots } from "../program/entries.js";
import type { Program } from "../program/program.js";
import type { Collection } from "./collection.js";
import type { ProjectInput } from "./input-data.js";
import type { Progress, SourceProject } from "./project.js";

export type Outcome = Program | InputIssue | Diagnostics | LimitIssue;

export function checkProject(project: mut<SourceProject>): Outcome {
    const progress = project.finish();
    return progress === null ? InputIssue.late("project", null) : checkProgress(move(progress), project.input);
}

function checkProgress(progress: owned<Progress>, input: ProjectInput): Outcome {
    const problems = move(progress.problems);
    progress.problems = null;
    const reports = move(progress.reports);
    progress.reports = null;
    if (problems === null) throw new Error("Finished project");
    if (problems.stopped() || reports === null) return move(problems).issue();
    return checkCollected(progress.collection, input, move(reports));
}

function checkCollected(collection: mut<Collection>, input: ProjectInput, reports: owned<Reports>): Outcome {
    if (reports.stopped()) return move(reports).limit();
    let positions = new Uint32Vector(collection.admitted.roots.count());
    let closure = new Closure();
    const syntax = collection.discovery.close(collection.admitted.catalog, collection.admitted.paths,
        collection.admitted.roots, positions, closure, reports);
    if (syntax === null) return move(reports).limit();
    const bindings = bindProject(move(syntax), closure, input.prelude, reports);
    if (bindings === null) return move(reports).limit();
    const roots = new Roots(input.application, positions);
    const program = compile(bindings, roots, reports);
    if (reports.stopped()) return move(reports).limit();
    if (reports.hasErrors()) return reports.rejection(bindings.syntax());
    if (program === null) throw new Error("No program and no finding");
    return move(program);
}
