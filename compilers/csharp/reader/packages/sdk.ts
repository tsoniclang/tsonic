import type { ImplicitlyCopyable } from "@platform/core";
import { evaluated, pack } from "./assets";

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
        this.evaluation = values[7];
        this.runtimeId = values[8];
        this.root = values[3];
        this.tools = values[4];
        let enabled = false;
        const flags = values[5].replaceAll(",", ";").replaceAll(" ", ";").replaceAll("\t", ";");
        for (const flag of flags.split(";")) {
            if (flag.startsWith("runtime-async=")) {
                enabled = flag === "runtime-async=on";
            }
        }
        this.asynchronous = enabled;
        const prefix = values[6].replaceAll("\\", "/") + "/";
        let dependency = "";
        for (let i: uint32 = 9; i < values.len() && !values[i].isEmpty(); i += 1) {
            if (values[i].replaceAll("\\", "/").startsWith(prefix)) {
                dependency = values[i];
                break;
            }
        }
        this.dependency = dependency;
    }
}

export class ProjectReference implements ImplicitlyCopyable {
    readonly path: string;
    readonly framework: string;

    constructor(path: string, framework: string) {
        this.path = path;
        this.framework = framework;
    }
}

// Evaluate imports, conditions and global.json in the project's directory.
// Metadata reading and provider validation reuse this selected pack.
export function selectedPack(
    project: string,
    sources: mut<string[]>,
    references: mut<ProjectReference[]>,
    nearest: string | null,
    inputs: mut<Set<string>>,
): Project {
    inputs.insert(project);
    const values = evaluated(project, nearest ?? "");
    if (values[0].isEmpty()) {
        throw new Error("Missing TargetFramework");
    }
    if (
        nearest === null &&
        (values[0] !== targetFramework || values[1] !== sdkVersion || values[2] !== referenceVersion)
    ) {
        throw new Error(
            `Expected SDK ${sdkVersion}, target ${targetFramework}, reference pack ${referenceVersion}. Found SDK ${values[1]}, target ${values[0]}, reference pack ${values[2]}.`,
        );
    }
    let index: uint32 = 9;
    while (index < values.len() && !values[index].isEmpty()) {
        sources.push(values[index]);
        index += 1;
    }
    index += 1;
    while (index < values.len() && !values[index].isEmpty()) {
        inputs.insert(values[index]);
        references.push(new ProjectReference(values[index], values[index + 1]));
        index += 2;
    }
    for (let i: uint32 = index + 1; i < values.len(); i += 1) {
        inputs.insert(values[i]);
    }
    return new Project(values);
}

export function framework(root: string): string[] {
    return pack(root, referenceVersion, targetFramework);
}
