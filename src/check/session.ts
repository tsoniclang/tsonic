import { selectRoots } from "../binding/modules.js";
import { bindProject } from "../binding/scopes.js";
import { finish } from "../checked/finalize.js";
import { Outcome } from "../checked/outcome.js";
import { Problems } from "../model/admission.js";
import { type DeclarationId, ModuleId } from "../model/ids.js";
import { Reports } from "../model/issues.js";
import { Choice } from "../platform/choice.js";
import type { uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import { admit } from "../project/input.js";
import type { SourceProject } from "../project/input-data.js";
import { resolveHeaders } from "../signatures/headers.js";
import { parseModule } from "../syntax/declarations.js";
import { type ParsedFile, Syntax } from "../syntax/tree.js";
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
    const reports = new Reports(input.limits());
    const files = new List<ParsedFile>();
    const positions = new Uint32Vector(input.rootCount());
    for (let index: uint32 = 0; index < input.rootCount(); index += 1) positions.append(0);
    for (let index: uint32 = 0; index < input.count(); index += 1) {
        const order = roots.at(index);
        if (order === 0) continue;
        const file = parseModule(input.unit(new ModuleId(index)), reports);
        if (file === null) return Outcome.limited(reports.limit());
        positions.replace(order - 1, files.count());
        files.append(file);
    }
    const syntax = new Syntax(files);
    const bindings = bindProject(syntax, reports);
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
    return Outcome.accepted(finish(syntax, bindings, headers, bodies, selected));
}
