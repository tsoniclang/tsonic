// Everything that JavaScript can call. A project is written from top to bottom: a function that adds to a module,
// a contract, an operation or a parameter adds to the last one.
import { Diagnostics } from "./diagnostics/diagnostics.js";
import { InputIssue } from "./diagnostics/input.js";
import { is, move, type mut, type owned, type uint32 } from "./platform/core.js";
import type { InputBytes } from "./platform/input.js";
import { appendRow, type List, popRow } from "./platform/list.js";
import { Program } from "./program/program.js";
import { checkProject } from "./project/check.js";
import { ContractOperation, ModuleContract, Refusal } from "./project/input-data.js";
import { SourceProject } from "./project/project.js";
import { Check } from "./public/check.js";
import { type EntryRow, entryRows, type ModuleRow, moduleRows } from "./public/program.js";
import { Wanted } from "./public/wanted.js";
import { Route } from "./source/catalog.js";
import { AnalysisLimits, EvaluationLimits, SourceLimits } from "./source/limits.js";
import { conditioned, parameterNamed } from "./source/parameter.js";
import { ModuleKey, SourcePaths } from "./source/project.js";

export function createProject(application: boolean, prelude: boolean): SourceProject {
    return new SourceProject(application, prelude);
}

export function limitSource(project: mut<SourceProject>, modules: uint32, bytes: uint32, nodes: uint32, diagnostics: uint32): void {
    project.input.limit().source = new SourceLimits(modules, bytes, nodes, diagnostics);
}

export function limitAnalysis(project: mut<SourceProject>, depth: uint32, work: uint32, instances: uint32): void {
    project.input.limit().analysis = new AnalysisLimits(depth, work, instances);
}

export function limitEvaluation(project: mut<SourceProject>, steps: uint32, frames: uint32, bytes: uint32): void {
    project.input.limit().evaluation = new EvaluationLimits(steps, frames, bytes);
}

// The bytes must not change before the project is checked.
export function addModule(project: mut<SourceProject>, instance: string, module: string, bytes: owned<InputBytes>): void {
    project.input.module(new ModuleKey(instance, module), move(bytes));
}

export function nameModule(project: mut<SourceProject>, logical: string, diagnostic: string): void {
    let input = project.input.lastModule();
    input.paths = new SourcePaths(logical, diagnostic);
}

export function addRoot(project: mut<SourceProject>, instance: string, module: string): void {
    project.input.root(new ModuleKey(instance, module));
}

// In the package `owner` the specifier means this module.
export function mapModule(project: mut<SourceProject>, owner: string, specifier: string, instance: string, module: string): void {
    project.input.mapping(new Route(owner, specifier, new ModuleKey(instance, module)));
}

export function addContract(project: mut<SourceProject>, instance: string, module: string, revision: string, text: string): void {
    let input = project.input.lastModule();
    input.contract = new ModuleContract(new ModuleKey(instance, module), revision, text);
}

export function addOperation(project: mut<SourceProject>, start: uint32, mayFail: boolean, independent: boolean,
    reentrant: boolean): void {
    let contract = project.input.lastContract();
    appendRow(contract.operations, new ContractOperation(start, mayFail, independent, reentrant));
}

export function addParameter(project: mut<SourceProject>, normal: string, failure: string, retained: boolean,
    callback: string): void {
    let operation = project.input.lastOperation();
    appendRow(operation.parameters, parameterNamed(normal, failure, retained, callback));
}

export function requireCondition(project: mut<SourceProject>, condition: string, obligation: string | null): void {
    let operation = project.input.lastOperation();
    const rule = popRow(operation.parameters);
    appendRow(operation.parameters, rule === null ? null : conditioned(rule, condition, obligation));
}

export function requireObligation(project: mut<SourceProject>, obligation: string): void {
    let operation = project.input.lastOperation();
    operation.obligation = obligation;
}

// The module exists for this target only.
export function restrictModule(project: mut<SourceProject>, instance: string, module: string): void {
    project.input.restrict(new ModuleKey(instance, module));
}

// The modules that are missing. The caller adds or refuses each of them and asks again.
export function wantedModules(project: mut<SourceProject>): Wanted { return new Wanted(project.wanted()); }

// Every name behind a point in the sources that were found so far.
export function spelledMembers(project: mut<SourceProject>): List<string> { return project.spelled(); }

export function answerMissing(project: mut<SourceProject>, instance: string, path: string): void {
    project.input.refuse(new Refusal(instance, path, false, null));
}

export function answerUnknown(project: mut<SourceProject>, instance: string, specifier: string, reason: string): void {
    project.input.refuse(new Refusal(instance, specifier, true, reason));
}

export function checkSource(project: mut<SourceProject>): Check {
    const outcome = checkProject(project);
    if (is<Program>(outcome)) return Check.accepted(move(outcome));
    if (is<InputIssue>(outcome)) return Check.invalid(outcome);
    if (is<Diagnostics>(outcome)) return Check.rejected(outcome);
    return Check.limited(outcome);
}

export function programModules(program: Program): List<ModuleRow> { return moduleRows(program); }
export function programEntries(program: Program): List<EntryRow> { return entryRows(program); }
