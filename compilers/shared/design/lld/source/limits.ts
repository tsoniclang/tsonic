/** [lld]
 * Data and work: Source bounds, analysis bounds and evaluation bounds in the public record
 * Excludes: spending a limit
 */

import { design } from "../design.js";
import type { ImplicitlyCopyable, uint32 } from "../platform/core.js";

export class SourceLimits implements ImplicitlyCopyable {
    readonly modules: uint32;
    readonly bytes: uint32;
    readonly nodes: uint32;
    readonly diagnostics: uint32;

    constructor(modules: uint32, bytes: uint32, nodes: uint32, diagnostics: uint32) {
        design();
    }
}

export class AnalysisLimits implements ImplicitlyCopyable {
    readonly depth: uint32;
    readonly work: uint32;
    readonly instances: uint32;

    constructor(depth: uint32, work: uint32, instances: uint32) {
        design();
    }
}

export class EvaluationLimits implements ImplicitlyCopyable {
    readonly steps: uint32;
    readonly frames: uint32;
    readonly bytes: uint32;

    constructor(steps: uint32, frames: uint32, bytes: uint32) {
        design();
    }
}

export class ProjectLimits implements ImplicitlyCopyable {
    readonly source: SourceLimits;
    readonly analysis: AnalysisLimits;
    readonly evaluation: EvaluationLimits;

    constructor(source: SourceLimits, analysis: AnalysisLimits, evaluation: EvaluationLimits) {
        design();
    }
}
