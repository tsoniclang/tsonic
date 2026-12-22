import { attach, attached, inspect, present, protect, type PrivateValue } from "../platform/private.js";
import type { ImplicitlyCopyable, uint32 } from "../platform/core.js";

class EvaluationLimitsFields implements ImplicitlyCopyable {
    readonly steps: uint32;
    readonly frames: uint32;
    readonly bytes: uint32;

    constructor(steps: uint32, frames: uint32, bytes: uint32) {
        this.steps = steps;
        this.frames = frames;
        this.bytes = bytes;
    }
}

export class EvaluationLimits implements ImplicitlyCopyable {
    private readonly slot: PrivateValue<EvaluationLimitsFields>;

    constructor(steps: uint32, frames: uint32, bytes: uint32) {
        this.slot = protect("EvaluationLimits", new EvaluationLimitsFields(steps, frames, bytes));
        this.attach();
    }

    private attach(): void { attach(this, this.slot); }

    static present(value: EvaluationLimits): boolean {
        return present(value, "EvaluationLimits") && attached(value, value.slot);
    }

    steps(): uint32 { return inspect(this, this.slot, "EvaluationLimits").steps; }
    frames(): uint32 { return inspect(this, this.slot, "EvaluationLimits").frames; }
    bytes(): uint32 { return inspect(this, this.slot, "EvaluationLimits").bytes; }
}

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

class ProjectLimitsFields implements ImplicitlyCopyable {
    readonly source: SourceLimits;
    readonly analysis: AnalysisLimits;
    readonly evaluation: EvaluationLimits;

    constructor(source: SourceLimits, analysis: AnalysisLimits, evaluation: EvaluationLimits) {
        this.source = source;
        this.analysis = analysis;
        this.evaluation = evaluation;
    }
}

export class ProjectLimits implements ImplicitlyCopyable {
    private readonly slot: PrivateValue<ProjectLimitsFields>;

    constructor(source: SourceLimits, analysis: AnalysisLimits, evaluation: EvaluationLimits) {
        this.slot = protect("ProjectLimits", new ProjectLimitsFields(source, analysis, evaluation));
        this.attach();
    }

    private attach(): void { attach(this, this.slot); }

    static present(value: ProjectLimits): boolean {
        return present(value, "ProjectLimits") && attached(value, value.slot);
    }

    modules(): uint32 {
        return inspect(this, this.slot, "ProjectLimits").source.modules;
    }

    bytes(): uint32 {
        return inspect(this, this.slot, "ProjectLimits").source.bytes;
    }

    nodes(): uint32 {
        return inspect(this, this.slot, "ProjectLimits").source.nodes;
    }

    diagnostics(): uint32 {
        return inspect(this, this.slot, "ProjectLimits").source.diagnostics;
    }

    depth(): uint32 {
        return inspect(this, this.slot, "ProjectLimits").analysis.depth;
    }

    instances(): uint32 {
        return inspect(this, this.slot, "ProjectLimits").analysis.instances;
    }

    evaluation(): EvaluationLimits { return inspect(this, this.slot, "ProjectLimits").evaluation; }

    work(): uint32 {
        return inspect(this, this.slot, "ProjectLimits").analysis.work;
    }
}
