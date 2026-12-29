// Projects and limits for tests of single stages.
import {
    AnalysisLimits,
    EvaluationLimits,
    ModuleKey,
    ProjectLimits,
    SourceLimits,
    type SourceProject,
    addModule,
    addRoot,
    createProject,
    limitAnalysis,
    limitEvaluation,
    limitSource,
    nameModule,
} from "../owners/client.mjs";

const most = 0xffff_ffff;
const all = {
    modules: most,
    bytes: most,
    nodes: most,
    diagnostics: most,
    depth: 128,
    work: most,
    instances: most,
    steps: most,
    frames: most,
    allocated: most,
};

export type Limits = Partial<typeof all>;

export interface ModuleText {
    readonly key: ModuleKey;
    readonly bytes: string | Uint8Array;
    readonly logical?: string;
    readonly physical?: string;
    readonly diagnostic?: string;
}

export function root(): ModuleKey {
    return new ModuleKey("app", "entry", 0);
}

// What is not given has the largest value. The depth is 128.
export function limitsOf(given: Limits = {}): ProjectLimits {
    const limits = { ...all, ...given };
    return new ProjectLimits(
        new SourceLimits(limits.modules, limits.bytes, limits.nodes, limits.diagnostics),
        new AnalysisLimits(limits.depth, limits.work, limits.instances),
        new EvaluationLimits(limits.steps, limits.frames, limits.allocated),
    );
}

export function limit(project: SourceProject, given: Limits = {}): void {
    const limits = { ...all, ...given };
    limitSource(project, limits.modules, limits.bytes, limits.nodes, limits.diagnostics);
    limitAnalysis(project, limits.depth, limits.work, limits.instances);
    limitEvaluation(project, limits.steps, limits.frames, limits.allocated);
}

export function add(project: SourceProject, { key, bytes, logical, physical, diagnostic }: ModuleText): void {
    addModule(project, key.instance, key.module, typeof bytes === "string" ? new TextEncoder().encode(bytes) : bytes);
    if (logical !== undefined) {
        nameModule(project, logical, physical ?? logical, diagnostic ?? logical);
    }
}

// A list of roots makes a library, a single key an application.
export function projectOf(
    roots: ModuleKey | readonly ModuleKey[],
    modules: readonly ModuleText[],
    limits: Limits = {},
): SourceProject {
    const application = roots instanceof ModuleKey;
    const project = createProject(application);
    limit(project, limits);
    for (const module of modules) {
        add(project, module);
    }
    for (const key of application ? [roots] : roots) {
        addRoot(project, key.instance, key.module);
    }
    return project;
}
