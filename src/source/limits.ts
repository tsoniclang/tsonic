import type { ImplicitlyCopyable, uint32 } from "../platform/core.js";

export class SourceLimits implements ImplicitlyCopyable {
    readonly modules: uint32;
    readonly bytes: uint32;
    readonly nodes: uint32;
    readonly diagnostics: uint32;

    constructor(modules: uint32, bytes: uint32, nodes: uint32, diagnostics: uint32) {
        this.modules = modules;
        this.bytes = bytes;
        this.nodes = nodes;
        this.diagnostics = diagnostics;
    }
}

export class AnalysisLimits implements ImplicitlyCopyable {
    readonly depth: uint32;
    readonly work: uint32;
    readonly instances: uint32;

    constructor(depth: uint32, work: uint32, instances: uint32) {
        this.depth = depth;
        this.work = work;
        this.instances = instances;
    }
}

export class EvaluationLimits implements ImplicitlyCopyable {
    readonly steps: uint32;
    readonly frames: uint32;
    readonly bytes: uint32;

    constructor(steps: uint32, frames: uint32, bytes: uint32) {
        this.steps = steps;
        this.frames = frames;
        this.bytes = bytes;
    }
}

export class ProjectLimits implements ImplicitlyCopyable {
    readonly source: SourceLimits;
    readonly analysis: AnalysisLimits;
    readonly evaluation: EvaluationLimits;

    constructor(source: SourceLimits, analysis: AnalysisLimits, evaluation: EvaluationLimits) {
        this.source = source;
        this.analysis = analysis;
        this.evaluation = evaluation;
    }
}
