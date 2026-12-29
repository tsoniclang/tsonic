import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "@platform/core";

export const targetFramework = "net11.0";
export const sdkVersion = "11.0.100";
export const referenceVersion = "11.0.0";

export class Project implements ImplicitlyCopyable {
    readonly root: string;
    readonly tools: string;
    readonly asynchronous: boolean;
    readonly runtimeId: string;
    readonly evaluation: string;
    readonly dependency: string;

    constructor(values: string[]) {
        design();
    }
}

export class ProjectReference implements ImplicitlyCopyable {
    readonly path: string;
    readonly framework: string;

    constructor(path: string, framework: string) {
        design();
    }
}

export function selectedPack(
    project: string,
    sources: mut<string[]>,
    references: mut<ProjectReference[]>,
    nearest: string | null,
    inputs: mut<Set<string>>,
): Project {
    design();
}

export function framework(root: string): string[] {
    design();
}
