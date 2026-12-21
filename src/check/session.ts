import { discover } from "../binding/closure.js";
import { ModulePaths } from "../binding/paths.js";
import { selectRoots } from "../binding/modules.js";
import { bindProject } from "../binding/scopes.js";
import { finish } from "../checked/finalize.js";
import { Outcome } from "../checked/outcome.js";
import { Problems } from "../model/admission.js";
import type { DeclarationId } from "../model/ids.js";
import { Reports } from "../model/issues.js";
import { Choice } from "../platform/choice.js";
import type { Uint32Vector } from "../platform/uint32-vector.js";
import { admit } from "../project/input.js";
import type { SourceProject } from "../project/input-data.js";
import { resolveHeaders } from "../signatures/headers.js";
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
    const roots = selectRoots(input, problems);
    if (roots === null) return failedInput(problems);
    const paths = ModulePaths.create(input, problems);
    if (paths === null) return failedInput(problems);
    const reports = new Reports(input.limits(), problems.takeWork());
    const closure = discover(input, roots, paths, reports);
    if (closure === null) return Outcome.limited(reports.limit());
    const syntax = closure.syntax;
    const positions = closure.roots;
    const bindings = bindProject(closure, reports);
    if (bindings === null) return Outcome.limited(reports.limit());
    const headers = resolveHeaders(syntax, bindings, reports);
    if (headers === null) return Outcome.limited(reports.limit());
    const bodies = checkBodies(syntax, bindings, headers, reports);
    if (bodies === null) return Outcome.limited(reports.limit());
    let selected: Choice<DeclarationId, Uint32Vector>;
    if (input.isApplication()) {
        const entry = selectApplication(syntax, syntax.file(positions.at(0)), bindings, headers, reports);
        if (reports.stopped()) return Outcome.limited(reports.limit());
        if (entry === null) return Outcome.rejected(reports.rejection(syntax));
        selected = Choice.left(entry);
    } else {
        selected = Choice.right(positions);
    }
    if (reports.hasErrors()) return Outcome.rejected(reports.rejection(syntax));
    if (!syntax.admitPass("publication", reports)) return Outcome.limited(reports.limit());
    return Outcome.accepted(finish(closure, bindings, headers, bodies, selected));
}
