import { design } from "../design.js";
import { type Project } from "../reader/packages/sdk";
import { Inputs } from "../reader/packages/record";

export class ProjectFiles {
    readonly files: string[];
    readonly edges: string[];
    readonly folder: string | null;
    readonly evaluation: string;
    constructor(files: owned<string[]>, edges: owned<string[]>, evaluation: string, folder: string | null) {
        design();
    }

    describe(project: string, inputs: string[], sources: Set<string>): string {
        design();
    }
}

export class Providers {
    roots: string[];
    inputs: Set<string>;
    parts: Map<string, ProjectFiles>;
    sdk: Project | null;
    identities: Map<string, string>;

    constructor() {
        design();
    }

    imports(this: mut<Providers>, inputs: mut<Inputs>): void {
        design();
    }

    dependencies(this: mut<Providers>): void {
        design();
    }

    select(this: mut<Providers>, project: string): Project {
        design();
    }

    packageRoot(path: string): string {
        design();
    }

    requireProject(path: string): void {
        design();
    }

    source(this: mut<Providers>, folder: string, path: string): void {
        design();
    }
}
