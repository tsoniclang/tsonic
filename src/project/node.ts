import { readFileSync } from "node:fs";
import type { ExternalModule } from "./contracts.js";
import type { uint32 } from "../platform/core.js";
import { Choice } from "../platform/choice.js";
import type { ModuleKey, ProjectLimits } from "../model/project.js";
import { type ModuleMapping, type ProjectRoot, SourceInput, SourceProject } from "./input-data.js";

export class FileInput {
    readonly #key: ModuleKey;
    readonly #logicalPath: string;
    readonly #diagnosticPath: string;
    readonly #physicalPath: string;
    readonly #external: ExternalModule | null;

    constructor(key: ModuleKey, logicalPath: string, diagnosticPath: string, physicalPath: string,
        external: ExternalModule | null = null) {
        this.#external = external;
        this.#key = key;
        this.#logicalPath = logicalPath;
        this.#diagnosticPath = diagnosticPath;
        this.#physicalPath = physicalPath;
    }

    key(): ModuleKey {
        return this.#key;
    }

    logicalPath(): string {
        return this.#logicalPath;
    }

    diagnosticPath(): string {
        return this.#diagnosticPath;
    }

    external(): ExternalModule | null { return this.#external; }

    physicalPath(): string {
        return this.#physicalPath;
    }
}

export class FileFailure {
    readonly #index: uint32;
    readonly #path: string;
    readonly #code: string;

    constructor(index: uint32, path: string, code: string) {
        this.#index = index;
        this.#path = path;
        this.#code = code;
    }

    index(): uint32 {
        return this.#index;
    }

    path(): string {
        return this.#path;
    }

    operation(): "read" {
        return "read";
    }

    code(): string {
        return this.#code;
    }
}

export type FileRead = Choice<SourceProject, FileFailure>;

export function readProject(root: ProjectRoot, files: readonly FileInput[], mappings: readonly ModuleMapping[],
    limits: ProjectLimits, prelude: boolean = true): FileRead {
    const inputs: SourceInput[] = [];
    let index: uint32 = 0;
    for (const file of files) {
        const physicalPath = file.physicalPath();
        let bytes: Uint8Array;
        try {
            bytes = readFileSync(physicalPath);
        } catch (error: unknown) {
            if (error instanceof Error && "code" in error && typeof error.code === "string") {
                return Choice.right<SourceProject, FileFailure>(new FileFailure(index, physicalPath, error.code));
            }
            throw error;
        }
        inputs.push(new SourceInput(file.key(), file.logicalPath(), file.diagnosticPath(), bytes, file.external()));
        index += 1;
    }
    return Choice.left<SourceProject, FileFailure>(new SourceProject(root, inputs, mappings, limits, prelude));
}
