import { Uint32Vector } from "../base/uint32-vector.js";
import { Problems } from "../diagnostics/admission.js";
import type { Diagnostics } from "../diagnostics/diagnostics.js";
import type { InputIssue } from "../diagnostics/input.js";
import type { LimitIssue } from "../diagnostics/refusal.js";
import { Reports } from "../diagnostics/reports.js";
import { Closure } from "../names/closure.js";
import { selectRoots } from "../names/modules.js";
import { ModulePaths } from "../names/paths.js";
import { bindProject } from "../names/scopes.js";
import { Error, move } from "../platform/core.js";
import { compile } from "../program/compile.js";
import { Roots } from "../program/entries.js";
import type { Program } from "../program/program.js";
import type { SourceProject } from "./input-data.js";
import { admit } from "./input.js";

export type Outcome = Program | InputIssue | Diagnostics | LimitIssue;

export function checkProject(project: SourceProject): Outcome {
    let problems = new Problems();
    const input = admit(project, problems);
    if (input === null) return move(problems).issue();
    const selected = selectRoots(input, problems);
    if (selected === null) return move(problems).issue();
    const paths = ModulePaths.create(input, problems);
    if (paths === null) return move(problems).issue();
    let reports = new Reports(input.limits(), move(problems).takeWork());
    let positions = new Uint32Vector(input.rootCount());
    let closure = new Closure();
    const syntax = closure.discover(move(input), selected, paths, positions, reports);
    if (syntax === null) return move(reports).limit();
    const bindings = bindProject(move(syntax), closure, project.prelude, reports);
    if (bindings === null) return move(reports).limit();
    if (reports.hasErrors()) return reports.rejection(bindings.syntax());
    const roots = new Roots(project.application, positions);
    const program = compile(bindings, roots, reports);
    if (reports.stopped()) return move(reports).limit();
    if (reports.hasErrors()) return reports.rejection(bindings.syntax());
    if (program === null) throw new Error("No program and no finding");
    return move(program);
}
