import { evaluated, pack } from "./assets";

export const targetFramework = "net11.0";
export const sdkVersion = "11.0.100";
export const referenceVersion = "11.0.0";

// Evaluate imports, conditions and global.json in the project's directory.
// Metadata reading and provider validation reuse this selected pack.
export function selectedPack(project: string): string[] {
    const values = evaluated(project);
    if (values[0] !== targetFramework || values[1] !== sdkVersion || values[2] !== referenceVersion) {
        throw new Error(`Expected SDK ${sdkVersion}, target ${targetFramework}, reference pack ${referenceVersion}. Found SDK ${values[1]}, target ${values[0]}, reference pack ${values[2]}.`);
    }
    return [values[3], values[4]];
}

export function framework(root: string): string[] { return pack(root, referenceVersion, targetFramework); }
