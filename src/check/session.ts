import { selectRoot } from "../binding/modules.js";
import { bindModule } from "../binding/scopes.js";
import { finish } from "../checked/finalize.js";
import { Outcome } from "../checked/outcome.js";
import { Problems } from "../model/admission.js";
import { Reports } from "../model/issues.js";
import { admit } from "../project/input.js";
import type { SourceProject } from "../project/input-data.js";
import { resolveHeaders } from "../signatures/headers.js";
import { parseModule } from "../syntax/declarations.js";
import { selectApplication } from "./application.js";
import { checkBodies } from "./bodies.js";

function failedInput(problems: Problems): Outcome {
    const failure = problems.issue();
    return failure.isLeft() ? Outcome.invalid(failure.left()) : Outcome.limited(failure.right());
}

export function checkSource(project: SourceProject): Outcome {
    const problems = new Problems();
    const input = admit(project, problems);
    if (input === null) return failedInput(problems);
    const root = selectRoot(input, problems);
    if (root === null) return failedInput(problems);
    const unit = input.unit(root);
    const reports = new Reports(unit, input.limits());
    const syntax = parseModule(unit, reports);
    if (syntax === null) return Outcome.limited(reports.limit());
    const bindings = bindModule(syntax, reports);
    if (bindings === null) return Outcome.limited(reports.limit());
    const headers = resolveHeaders(syntax, bindings, reports);
    if (headers === null) return Outcome.limited(reports.limit());
    const bodies = checkBodies(syntax, bindings, headers, reports);
    if (bodies === null) return Outcome.limited(reports.limit());
    const selected = selectApplication(syntax, bindings, headers, reports);
    if (reports.stopped()) return Outcome.limited(reports.limit());
    if (reports.hasErrors()) return Outcome.rejected(reports.rejection(syntax));
    if (selected === null) throw new Error("Entry selection requires a decision");
    if (!reports.admitWork("publication", syntax.count(), syntax.span(syntax.root()))) return Outcome.limited(reports.limit());
    return Outcome.accepted(finish(syntax, bindings, headers, bodies, selected));
}
