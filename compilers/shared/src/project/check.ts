import type { ProjectLimits } from "../source/limits.js";
import type { Diagnostics } from "../diagnostics/diagnostics.js";
import { type InputCause, InputIssue, ItemLabel } from "../diagnostics/input.js";
import type { LimitIssue } from "../diagnostics/refusal.js";
import { Counter } from "../diagnostics/counter.js";
import { Problems } from "../diagnostics/admission.js";
import { budgetWork } from "../diagnostics/dimensions.js";
import { Reports } from "../diagnostics/reports.js";
import { Closure } from "../names/bindings/closure.js";
import { bindProject, type Bindings } from "../names/resolution/scopes.js";
import { appendRow, createList } from "../platform/list.js";
import { Error, is, move, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { compile, Evidence } from "../program/assembly/compile.js";
import { Roots } from "../program/applications/entries.js";
import type { Assembly } from "../program/rows/program.js";
import { Syntax } from "../syntax/tree/tree.js";
import type { Collection } from "./collection.js";
import { placeItems } from "./descriptions.js";
import type { ParsedFile } from "../syntax/events/file.js";
import { parseModule } from "../syntax/declarations/declarations.js";
import { Admitted, admitLimits } from "./input.js";
import type { ProjectInput } from "./input-data.js";
import { Places } from "./places.js";
import type { Progress, SourceProject } from "./project.js";

export class Inspection {
    queryLimits: ProjectLimits | null;
    parsed: Syntax | null;
    bound: Bindings | null;
    evidence: Evidence;

    constructor() {
        this.queryLimits = null;
        this.parsed = null;
        this.bound = null;
        this.evidence = new Evidence();
    }

    syntax(): borrow<Syntax | null, this> {
        const bound: borrow<Bindings | null> = this.bound;
        return bound === null ? this.parsed : bound.syntax();
    }
}

// Admission, decoding and syntax are identical to a project check. No import
// request or binding belongs to a client asking about a single text.
export function readFileSyntax(project: mut<SourceProject>, inspection: mut<Inspection>): Outcome | null {
    let problems = new Problems();
    const limits = admitLimits(project.input, problems);
    if (limits === null) {
        return move(problems).issue();
    }
    let reports = new Reports(limits, new Counter(budgetWork, limits.analysis.work));
    reports.inspecting = true;
    let admitted = new Admitted();
    if (!admitted.admit(project.input, true, problems, reports)) {
        if (problems.stopped()) {
            return move(problems).issue();
        }
        return move(reports).limit(admitted.catalog);
    }
    reports.continueBytes(move(problems).takeBytes());
    const root = admitted.roots.at(0);
    const parsed = parseModule(admitted.catalog.take(root), reports);
    if (parsed === null) {
        return move(reports).limit(admitted.catalog);
    }
    let files = createList<ParsedFile>();
    appendRow(files, move(parsed));
    const syntax = new Syntax(move(files), admitted.take());
    if (reports.hasErrors()) {
        const errors = reports.rejection(new Places(syntax, project.input));
        inspection.parsed = move(syntax);
        return move(errors);
    }
    inspection.parsed = move(syntax);
    return null;
}

export type Outcome = Assembly | InputIssue | Diagnostics | LimitIssue;

export function checkProject(project: mut<SourceProject>): Outcome {
    let unused = new Inspection();
    return inspectSource(project, unused);
}

export function inspectSource(project: mut<SourceProject>, inspection: mut<Inspection>): Outcome {
    const progress = project.finish();
    return progress === null
        ? InputIssue.late("project", null)
        : checkProgress(move(progress), project.input, inspection);
}

function checkProgress(progress: owned<Progress>, input: ProjectInput, inspection: mut<Inspection>): Outcome {
    inspection.queryLimits = progress.queryLimits;
    const problems = move(progress.problems);
    progress.problems = null;
    let reports = move(progress.reports);
    progress.reports = null;
    if (problems === null) {
        throw new Error("The problems of this project have already been taken");
    }
    if (problems.stopped() || reports === null) {
        return move(problems).issue();
    }
    reports.continueBytes(move(problems).takeBytes());
    return checkCollected(progress.collection, input, move(reports), inspection);
}

// Only the first refusal needs the source offsets and the text that explains it.
function cause(syntax: Syntax, input: ProjectInput, reports: Reports, position: uint32): InputCause {
    return reports.causeAt(position, new Places(syntax, input), span => {
        const file = syntax.find(span.key());
        return file === null ? null : syntax.file(file).parsed.unit().text().slice(span.start(), span.end());
    });
}

// A finding in a described module is no fault of the program. It says that the description is wrong.
function fault(admitted: Admitted, syntax: Syntax, reports: Reports, input: ProjectInput): InputIssue | null {
    if (admitted.described.count() === 0 && admitted.wrappers === null) {
        return null;
    }
    for (let position: uint32 = 0; position < reports.findingCount(); position += 1) {
        const span = reports.spanAt(position);
        const key = span.key();
        const wrappers = admitted.wrappers;
        if (wrappers !== null && wrappers.key.compare(key) === 0) {
            return InputIssue.inside(wrappers.registration, null, cause(syntax, input, reports, position));
        }
        for (let row: uint32 = 0; row < admitted.described.count(); row += 1) {
            if (admitted.catalog.key(admitted.described.at(row)).compare(key) !== 0) {
                continue;
            }
            const id = syntax.items.around(key, span.start());
            const item = id === null ? null : syntax.items.find(id);
            const native = item === null ? null : syntax.items.at(item).native;
            return InputIssue.inside(
                key,
                id === null ? null : new ItemLabel(id, native),
                cause(syntax, input, reports, position),
            );
        }
    }
    return null;
}

function checkCollected(
    collection: mut<Collection>,
    input: ProjectInput,
    reports: owned<Reports>,
    inspection: mut<Inspection>,
): Outcome {
    if (reports.stopped()) {
        return move(reports).limit(collection.admitted.catalog);
    }
    let closure = new Closure();
    const items = collection.admitted.take();
    let syntax = collection.discovery.close(
        collection.admitted.catalog,
        collection.admitted.paths,
        closure,
        move(items),
        reports,
    );
    if (syntax === null) {
        return move(reports).limit(collection.admitted.catalog);
    }
    const early = fault(collection.admitted, syntax, reports, input);
    if (early !== null) {
        if (reports.inspecting) {
            inspection.parsed = move(syntax);
        }
        return move(early);
    }
    const misplaced = placeItems(input, syntax);
    if (misplaced !== null) {
        if (reports.inspecting) {
            inspection.parsed = move(syntax);
        }
        return move(misplaced);
    }
    let bindings = bindProject(move(syntax), closure, reports);
    if (bindings === null) {
        return move(reports).limit(collection.admitted.catalog);
    }
    if (is<Syntax>(bindings)) {
        const issue = fault(collection.admitted, bindings, reports, input);
        if (issue !== null) {
            if (reports.inspecting) {
                inspection.parsed = move(bindings);
            }
            return move(issue);
        }
        const errors = reports.rejection(new Places(bindings, input));
        if (reports.inspecting) {
            inspection.parsed = move(bindings);
        }
        return move(errors);
    }
    const roots = new Roots(input.application, closure.roots, input.drivers, collection.admitted.wrappers);
    const assembly = compile(bindings, roots, reports, inspection.evidence);
    const keep = reports.inspecting;
    const outcome = result(bindings, collection, input, move(assembly), move(reports));
    if (keep) {
        inspection.bound = move(bindings);
    }
    return move(outcome);
}

function result(
    bindings: Bindings,
    collection: Collection,
    input: ProjectInput,
    assembly: owned<Assembly | null>,
    reports: owned<Reports>,
): Outcome {
    if (reports.stopped()) {
        return move(reports).limit(collection.admitted.catalog);
    }
    const late = fault(collection.admitted, bindings.syntax(), reports, input);
    if (late !== null) {
        return move(late);
    }
    if (reports.hasErrors()) {
        return reports.rejection(new Places(bindings.syntax(), input));
    }
    if (assembly === null) {
        throw new Error("No program and no finding");
    }
    return move(assembly);
}
