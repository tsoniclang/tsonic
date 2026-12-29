import { design } from "../design.js";
import type { CSharpProject } from "../src/project/emission";

export function rawDigest(project: CSharpProject): string | null {
    design();
}

export function projectPath(path: string): string {
    design();
}

export class RawSources {
    files: Map<string, string>;
    references: string[];
    usings: string;

    constructor() {
        design();
    }

    add(this: mut<RawSources>, path: string, digest: string): void {
        design();
    }

    identity(): string {
        design();
    }
}

export function rawTarget(
    rows: mut<string[]>,
    digest: string | null,
    raw: RawSources,
    folder: string,
    condition: string,
): void {
    design();
}
