import type { Project } from "@tsoniclang/tsts";

type Environment = Pick<Project,
    "currentDirectory" | "files" | "useCaseSensitiveFileNames" | "includeBundledLibraries" | "selectedLibraries"
>;

type Roots = {
    readonly mode: "roots";
    readonly rootFiles: readonly string[];
    readonly compilerOptions: NonNullable<Project["compilerOptions"]>;
    readonly configFileName?: never;
};

type Config = {
    readonly mode: "config";
    readonly configFileName: string;
    readonly rootFiles?: never;
    readonly compilerOptions?: never;
};

export type SourceProject = Environment & (Roots | Config);

export type InvalidRequest = {
    readonly kind: "invalid-request";
    readonly field: keyof SourceProject | "extensions";
};

type PreparedProject =
    | InvalidRequest
    | { readonly kind: "ready"; readonly options: Project };

function absolute(path: string): boolean {
    return typeof path === "string" && /^(?:[\\/]|[A-Za-z]:[\\/])/.test(path);
}

export function prepareProject(project: SourceProject): PreparedProject {
    if (!absolute(project.currentDirectory)) {
        return { kind: "invalid-request", field: "currentDirectory" };
    }
    if (!(project.files instanceof Map)) {
        return { kind: "invalid-request", field: "files" };
    }
    for (const [name, text] of project.files) {
        if (typeof name !== "string" || typeof text !== "string") return { kind: "invalid-request", field: "files" };
    }
    if (typeof project.useCaseSensitiveFileNames !== "boolean") {
        return { kind: "invalid-request", field: "useCaseSensitiveFileNames" };
    }
    if (typeof project.includeBundledLibraries !== "boolean") {
        return { kind: "invalid-request", field: "includeBundledLibraries" };
    }
    if (project.selectedLibraries !== undefined && !(project.selectedLibraries instanceof Map)) {
        return { kind: "invalid-request", field: "selectedLibraries" };
    }
    if (project.selectedLibraries) {
        for (const [name, path] of project.selectedLibraries) {
            if (typeof name !== "string" || typeof path !== "string") {
                return { kind: "invalid-request", field: "selectedLibraries" };
            }
        }
    }
    if ("extensionHostOptions" in project || "modules" in project || "extensions" in project) {
        return { kind: "invalid-request", field: "extensions" };
    }

    const environment: Environment = {
        currentDirectory: project.currentDirectory,
        files: project.files,
        useCaseSensitiveFileNames: project.useCaseSensitiveFileNames,
        includeBundledLibraries: project.includeBundledLibraries,
        ...(project.selectedLibraries === undefined ? {} : { selectedLibraries: project.selectedLibraries }),
    };

    switch (project.mode) {
        case "config": {
            if ("rootFiles" in project || "compilerOptions" in project) {
                return { kind: "invalid-request", field: "mode" };
            }
            const { configFileName } = project;
            if (!absolute(configFileName) || !environment.files.has(configFileName)) {
                return { kind: "invalid-request", field: "configFileName" };
            }
            return { kind: "ready", options: { ...environment, configFileName } };
        }
        case "roots": {
            if ("configFileName" in project) {
                return { kind: "invalid-request", field: "mode" };
            }
            const { rootFiles, compilerOptions } = project;
            if (!Array.isArray(rootFiles)) {
                return { kind: "invalid-request", field: "rootFiles" };
            }
            for (const name of rootFiles) {
                if (typeof name !== "string") return { kind: "invalid-request", field: "rootFiles" };
            }
            if (typeof compilerOptions !== "object" || compilerOptions === null || Array.isArray(compilerOptions)) {
                return { kind: "invalid-request", field: "compilerOptions" };
            }
            return { kind: "ready", options: { ...environment, rootFiles, compilerOptions } };
        }
        default:
            return { kind: "invalid-request", field: "mode" };
    }
}
