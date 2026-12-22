import { readFileSync } from "node:fs";
import { chooseLeft, chooseRight, type Choice } from "../owners/client.mjs";
import { type ExternalModule, type ModuleKey, type ModuleMapping, type ProjectLimits,
    type ProjectRoot, SourceInput, SourceProject } from "../reader/client.mjs";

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
    readonly #index: number;
    readonly #path: string;
    readonly #code: string;

    constructor(index: number, path: string, code: string) {
        this.#index = index;
        this.#path = path;
        this.#code = code;
    }

    index(): number {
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
    limits: ProjectLimits, prelude: boolean = true, libraries: readonly SourceInput[] = []): FileRead {
    const inputs: SourceInput[] = [];
    let index: number = 0;
    for (const file of files) {
        const physicalPath = file.physicalPath();
        let bytes: Uint8Array;
        try {
            bytes = readFileSync(physicalPath);
        } catch (error: unknown) {
            if (error instanceof Error && "code" in error && typeof error.code === "string") {
                return chooseRight<SourceProject, FileFailure>(new FileFailure(index, physicalPath, error.code));
            }
            throw error;
        }
        inputs.push(new SourceInput(file.key(), file.logicalPath(), file.diagnosticPath(), bytes, file.external()));
        index += 1;
    }
    for (const library of libraries) inputs.push(library);
    return chooseLeft<SourceProject, FileFailure>(new SourceProject(root, inputs, mappings, limits, prelude));
}
