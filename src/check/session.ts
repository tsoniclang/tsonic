import { chargePublication } from "../diagnostics/dimensions.js";
import { is, move, type owned } from "../platform/core.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { Closure } from "../names/closure.js";
import { ModulePaths } from "../names/paths.js";
import { selectRoots } from "../names/modules.js";
import { bindProject } from "../binding/scopes.js";
import { finish } from "../checked/finalize.js";
import { Outcome } from "../checked/outcome.js";
import { type InputIssue } from "../diagnostics/input.js";
import { Problems } from "../diagnostics/admission.js";
import { type DeclarationId } from "../names/declaration.js";
import { Reports } from "../diagnostics/reports.js";
import { admit } from "../project/input.js";
import type { SourceProject } from "../project/input-data.js";
import { resolveHeaders } from "../signatures/headers.js";
import { selectApplication } from "./application.js";
import { checkBodies } from "./bodies.js";

function failedInput(problems: owned<Problems>): Outcome {
    const failure = move(problems).issue();
    if (is<InputIssue>(failure)) return Outcome.invalid(move(failure));
    return Outcome.limited(move(failure));
}

export function checkSource(project: SourceProject): Outcome {
    let problems = new Problems();
    const input = admit(project, problems);
    if (input === null) return failedInput(move(problems));
    const roots = selectRoots(input, problems);
    if (roots === null) return failedInput(move(problems));
    const paths = ModulePaths.create(input, problems);
    if (paths === null) return failedInput(move(problems));
    let reports = new Reports(input.limits(), move(problems).takeWork());
    const prelude = input.prelude;
    const application = input.isApplication();
    let closure = new Closure();
    let positions = new Uint32Vector(input.rootCount());
    const discovered = closure.discover(move(input), roots, paths, positions, reports);
    if (discovered === null) return Outcome.limited(move(reports).limit());
    const bindings = bindProject(move(discovered), closure, prelude, reports);
    if (bindings === null) return Outcome.limited(move(reports).limit());
    const syntax = bindings.syntax();
    let headers = resolveHeaders(bindings, reports);
    if (headers === null) return Outcome.limited(move(reports).limit());
    const bodies = checkBodies(syntax, bindings, headers, reports);
    if (bodies === null) return Outcome.limited(move(reports).limit());
    let selected: DeclarationId | null = null;
    if (application) {
        selected = selectApplication(syntax, syntax.file(positions.at(0)), bindings, headers, reports);
        if (reports.stopped()) return Outcome.limited(move(reports).limit());
        if (selected === null) return Outcome.rejected(reports.rejection(syntax));
    }
    if (reports.hasErrors()) return Outcome.rejected(reports.rejection(syntax));
    if (!syntax.admitPass(chargePublication, reports)) return Outcome.limited(move(reports).limit());
    return Outcome.accepted(finish(move(positions), move(bindings), move(headers), move(bodies), selected));
}
