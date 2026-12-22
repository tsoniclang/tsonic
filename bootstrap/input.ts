import { move } from "./core.js";
import type { borrow, owned, uint32, uint64 } from "./core.js";
import { AnalysisLimits, SourceLimits, EvaluationLimits, ExternalBehavior, ExternalModule, ExternalOperation,
    ExternalParameter, ExternalWrites, ModuleKey, ModuleMapping, ProjectLimits, ProjectRoot, SourceInput,
    SourceProject } from "@tsonic/host";
import type { ChargeSite, CheckedProgram, ExternalAffinity, ExternalCallback, ExternalCondition, ExternalFailure, ExternalWrite,
    InputBytes, InputList, Outcome } from "@tsonic/host";

export function moduleKey(instance: string, path: string): ModuleKey {
    return new ModuleKey(instance, path);
}

export function mapModule(instance: string, specifier: string, destination: ModuleKey): ModuleMapping {
    return new ModuleMapping(instance, specifier, destination);
}

export function parameter(normal: ExternalWrite, failure: ExternalWrite, retained: boolean,
    callback: ExternalCallback, condition: ExternalCondition, obligation: string | null): ExternalParameter {
    return new ExternalParameter(new ExternalWrites(normal, failure), retained, callback, condition, obligation);
}

export function operation(start: uint32, parameters: owned<InputList<ExternalParameter>>, failure: ExternalFailure,
    affinity: ExternalAffinity, reentrant: boolean, obligation: string | null): ExternalOperation {
    const behavior = new ExternalBehavior(failure, affinity, reentrant, obligation);
    return new ExternalOperation(start, move(parameters), behavior);
}

export function contract(key: ModuleKey, revision: string, text: string,
    operations: owned<InputList<ExternalOperation>>): ExternalModule {
    return new ExternalModule(key, revision, text, move(operations));
}

export function source(key: ModuleKey, path: string, bytes: owned<InputBytes>,
    external: owned<ExternalModule | null>): SourceInput {
    return new SourceInput(key, path, path, move(bytes), move(external));
}

export function library(roots: owned<InputList<ModuleKey>>, inputs: owned<InputList<SourceInput>>,
    mappings: owned<InputList<ModuleMapping>>, limits: ProjectLimits, prelude: boolean): SourceProject {
    return new SourceProject(ProjectRoot.library(move(roots)), move(inputs), move(mappings), limits, prelude);
}

export function projectLimits(modules: uint32, bytes: uint32, nodes: uint32, diagnostics: uint32, depth: uint32,
    work: uint32, instances: uint32, steps: uint32, frames: uint32, allocated: uint32): ProjectLimits {
    const admission = new SourceLimits(modules, bytes, nodes, diagnostics);
    const analysis = new AnalysisLimits(depth, work, instances);
    return new ProjectLimits(admission, analysis, new EvaluationLimits(steps, frames, allocated));
}

export function outcomeKind(result: Outcome): string { return result.kind(); }
export function moduleCount(result: Outcome): uint32 { return result.program().modules().count(); }
export function declarationCount(result: Outcome): uint32 { return result.program().declarations().count(); }
export function entryCount(result: Outcome): uint32 { return result.program().entries().count(); }
export function inputIssue(result: Outcome): string { return result.inputIssues().at(0).code(); }
export function inputField(result: Outcome): string { return result.inputIssues().at(0).field(); }
export function inputPath(result: Outcome): string | null { return result.inputIssues().at(0).diagnosticPath(); }
export function inputPackage(result: Outcome): string | null {
    const key = result.inputIssues().at(0).key();
    return key === null ? null : key.packageInstance();
}
export function inputModule(result: Outcome): string | null {
    const key = result.inputIssues().at(0).key();
    return key === null ? null : key.module();
}
export function limitDimension(result: Outcome): string { return result.limit().dimension(); }
export function diagnosticCount(result: Outcome): uint32 { return result.diagnostics().count(); }
export function diagnosticCode(result: Outcome, index: uint32): string { return result.diagnostics().at(index).code(); }
export function diagnosticPath(result: Outcome, index: uint32): string { return result.diagnostics().at(index).diagnosticPath(); }
export function diagnosticLine(result: Outcome, index: uint32): uint32 { return result.diagnostics().at(index).line(); }
export function diagnosticColumn(result: Outcome, index: uint32): uint32 { return result.diagnostics().at(index).column(); }

// Ordinary application inputs use the same constructors and limits as the
// compiler library. Keep the Node adapter outside checked storage.
export function application(root: ModuleKey, inputs: owned<InputList<SourceInput>>,
    mappings: owned<InputList<ModuleMapping>>, limits: ProjectLimits, prelude: boolean): SourceProject {
    return new SourceProject(ProjectRoot.application(root), move(inputs), move(mappings), limits, prelude);
}

export function projectSource(key: ModuleKey, logical: string, path: string, bytes: owned<InputBytes>,
    external: owned<ExternalModule | null>): SourceInput {
    return new SourceInput(key, logical, path, move(bytes), move(external));
}

export function entryName(result: Outcome, index: uint32): string {
    const program = result.program();
    return program.entry(program.entries().at(index)).value().name();
}

export function entryResult(result: Outcome, index: uint32): string {
    const program = result.program();
    const entry = program.entry(program.entries().at(index));
    return program.type(entry.value().resultType()).value().kind();
}

export function limitUsed(result: Outcome): uint32 { return result.limit().used(); }
export function limitRequested(result: Outcome): uint64 { return result.limit().requested(); }
export function limitCeiling(result: Outcome): uint32 { return result.limit().ceiling(); }
export function limitOperation(result: Outcome): string { return result.limit().site().operation(); }

export function diagnosticStart(result: Outcome, index: uint32): uint32 { return result.diagnostics().at(index).span().start(); }
export function diagnosticEnd(result: Outcome, index: uint32): uint32 { return result.diagnostics().at(index).span().end(); }
export function diagnosticSpelling(result: Outcome, index: uint32): string | null { return result.diagnostics().at(index).spelling(); }
export function diagnosticProduction(result: Outcome, index: uint32): string | null { return result.diagnostics().at(index).production(); }
export function diagnosticExpected(result: Outcome, index: uint32): string | uint32 | null { return result.diagnostics().at(index).expected(); }
export function diagnosticActual(result: Outcome, index: uint32): string | uint32 | null { return result.diagnostics().at(index).actual(); }
export function relatedCount(result: Outcome, index: uint32): uint32 { return result.diagnostics().at(index).related().count(); }
export function relatedPath(result: Outcome, index: uint32, related: uint32): string {
    return result.diagnostics().at(index).related().at(related).diagnosticPath();
}
export function relatedStart(result: Outcome, index: uint32, related: uint32): uint32 {
    return result.diagnostics().at(index).related().at(related).span().start();
}
export function relatedEnd(result: Outcome, index: uint32, related: uint32): uint32 {
    return result.diagnostics().at(index).related().at(related).span().end();
}

export function checkedProgram(result: Outcome): borrow<CheckedProgram> { return result.program(); }
export function moduleName(result: Outcome, index: uint32): string {
    const program = result.program();
    return program.source(program.modules().at(index)).value().key().module();
}

export function relatedLine(result: Outcome, index: uint32, related: uint32): uint32 {
    return result.diagnostics().at(index).related().at(related).line();
}
export function relatedColumn(result: Outcome, index: uint32, related: uint32): uint32 {
    return result.diagnostics().at(index).related().at(related).column();
}

export function limitKind(result: Outcome): string { return result.limit().kind(); }
export function limitSite(result: Outcome): ChargeSite { return result.limit().site(); }
export function requestSite(site: ChargeSite): ChargeSite | null { return site.request(); }
export function siteModule(site: ChargeSite): string | null {
    const key = site.key();
    return key === null ? null : key.module();
}
export function siteStart(site: ChargeSite): uint32 | null {
    const span = site.span();
    return span === null ? null : span.start();
}

// Check that a published entry can be read back through its body and type.
export function entryLinked(result: Outcome, index: uint32): boolean {
    const program = result.program();
    const read = program.entry(program.entries().at(index));
    const fn = read.value();
    const body = program.use(fn.body(), fn.context());
    return body.value().node().same(fn.body()) && program.type(fn.callableType()).value().kind() === "Callable";
}
