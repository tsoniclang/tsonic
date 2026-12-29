import { design } from "../design.js";
import { type Project } from "../reader/packages/sdk";
import { Inputs } from "../reader/packages/record";

export class ProjectFiles {
    readonly files: string[];
    readonly edges: string;
    readonly evaluation: string;
    constructor(files: owned<string[]>, edges: string, evaluation: string) {
        design();
    }

    describe(project: string, inputs: string[]): string {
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

    source(this: mut<Providers>, path: string): void {
        design();
    }
}
