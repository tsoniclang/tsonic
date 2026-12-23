// Everything that JavaScript can call. A project is written from top to bottom: a function that adds to a module,
// a contract, an operation or a parameter adds to the last one.
import { Diagnostics } from "./diagnostics/diagnostics.js";
import { InputIssue } from "./diagnostics/input.js";
import { is, move, type mut, type owned, type uint32 } from "./platform/core.js";
import type { InputBytes } from "./platform/input.js";
import { appendRow, type List, popRow } from "./platform/list.js";
import { Program } from "./program/program.js";
import { checkProject } from "./project/check.js";
import { ContractOperation, ModuleContract, SourceProject } from "./project/input-data.js";
import { Check } from "./public/check.js";
import { type EntryRow, entryRows, type ModuleRow, moduleRows } from "./public/program.js";
import { Route } from "./source/catalog.js";
import { AnalysisLimits, EvaluationLimits, SourceLimits } from "./source/limits.js";
import { conditioned, parameterNamed } from "./source/parameter.js";
import { ModuleKey, SourcePaths } from "./source/project.js";

export function createProject(application: boolean, prelude: boolean): SourceProject {
    return new SourceProject(application, prelude);
}

export function limitSource(project: mut<SourceProject>, modules: uint32, bytes: uint32, nodes: uint32, diagnostics: uint32): void {
    project.limits.source = new SourceLimits(modules, bytes, nodes, diagnostics);
}

export function limitAnalysis(project: mut<SourceProject>, depth: uint32, work: uint32, instances: uint32): void {
    project.limits.analysis = new AnalysisLimits(depth, work, instances);
}

export function limitEvaluation(project: mut<SourceProject>, steps: uint32, frames: uint32, bytes: uint32): void {
    project.limits.evaluation = new EvaluationLimits(steps, frames, bytes);
}

// The bytes must not change before the project is checked.
export function addModule(project: mut<SourceProject>, instance: string, module: string, bytes: owned<InputBytes>): void {
    project.module(new ModuleKey(instance, module), move(bytes));
}

export function nameModule(project: mut<SourceProject>, logical: string, diagnostic: string): void {
    let input = project.lastModule();
    input.paths = new SourcePaths(logical, diagnostic);
}

export function addRoot(project: mut<SourceProject>, instance: string, module: string): void {
    project.root(new ModuleKey(instance, module));
}

// In the package `owner` the specifier means this module.
export function mapModule(project: mut<SourceProject>, owner: string, specifier: string, instance: string, module: string): void {
    project.mapping(new Route(owner, specifier, new ModuleKey(instance, module)));
}

export function addContract(project: mut<SourceProject>, instance: string, module: string, revision: string, text: string): void {
    let input = project.lastModule();
    input.contract = new ModuleContract(new ModuleKey(instance, module), revision, text);
}

export function addOperation(project: mut<SourceProject>, start: uint32, mayFail: boolean, independent: boolean,
    reentrant: boolean): void {
    let contract = project.lastContract();
    appendRow(contract.operations, new ContractOperation(start, mayFail, independent, reentrant));
}

export function addParameter(project: mut<SourceProject>, normal: string, failure: string, retained: boolean,
    callback: string): void {
    let operation = project.lastOperation();
    appendRow(operation.parameters, parameterNamed(normal, failure, retained, callback));
}

export function requireCondition(project: mut<SourceProject>, condition: string, obligation: string | null): void {
    let operation = project.lastOperation();
    const rule = popRow(operation.parameters);
    appendRow(operation.parameters, rule === null ? null : conditioned(rule, condition, obligation));
}

export function requireObligation(project: mut<SourceProject>, obligation: string): void {
    let operation = project.lastOperation();
    operation.obligation = obligation;
}

export function checkSource(project: SourceProject | null): Check {
    if (project === null) return Check.invalid(InputIssue.envelope("project"));
    const outcome = checkProject(project);
    if (is<Program>(outcome)) return Check.accepted(move(outcome));
    if (is<InputIssue>(outcome)) return Check.invalid(outcome);
    if (is<Diagnostics>(outcome)) return Check.rejected(outcome);
    return Check.limited(outcome);
}

export function programModules(program: Program): List<ModuleRow> { return moduleRows(program); }
export function programEntries(program: Program): List<EntryRow> { return entryRows(program); }
