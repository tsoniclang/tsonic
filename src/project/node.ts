import { readFileSync } from "node:fs";
import { ExternalParameter } from "../model/external.js";
import { ExternalModule, ExternalOperation } from "./contracts.js";
import type { uint32 } from "../platform/core.js";
import { Choice } from "../platform/choice.js";
import { ModuleKey, type ProjectLimits } from "../model/project.js";
import { type ModuleMapping, type ProjectRoot, SourceInput, SourceProject } from "./input-data.js";

// Ordinary source input for the scalar library used by portable modules.
// Offsets belong to this exact UTF-16 declaration text, including export.
export function coreBinding(packageInstance: string): SourceInput {
    const path = "platform/core.ts";
    const key = new ModuleKey(packageInstance, path);
    const catalog = 'import type { uint32 } from "tsonic/core";\n'
        + 'export type { uint32, int32, float64, mut, ImplicitlyCopyable } from "tsonic/core";\n'
        + 'export { Error } from "tsonic/resources";\n';
    const width = "export declare function isUint32(value: uint32): boolean;\n";
    const failure = "export declare function invalidRange(message: string): never;\n";
    const text = catalog + width + failure;
    const read = new ExternalParameter("None", "None", false, "Never", "None", null);
    const contract = new ExternalModule(key, "platform-core-1", text, [
        new ExternalOperation(catalog.length, [read], "Never", "Independent", false, null),
        new ExternalOperation(catalog.length + width.length, [read], "MayFail", "Independent", false, null),
    ]);
    return new SourceInput(key, path, path, new TextEncoder().encode(text), contract);
}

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
    limits: ProjectLimits, prelude: boolean = true, libraries: readonly SourceInput[] = []): FileRead {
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
    for (const library of libraries) inputs.push(library);
    return Choice.left<SourceProject, FileFailure>(new SourceProject(root, inputs, mappings, limits, prelude));
}
