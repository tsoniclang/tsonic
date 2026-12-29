import { selectedPack, ProjectReference, targetFramework, framework, type Project } from "../reader/packages/sdk";
import { holds, within } from "@command/settings/paths";
import { jsonOf } from "@command/package/metadata";
import { readFileSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { content } from "../reader/packages/digest";
import { projectImage } from "../reader/packages/assets";
import { Inputs, Reference } from "../reader/packages/record";
import { listed, quoted } from "@command/output/json";

export class ProjectFiles {
    readonly files: string[];
    readonly edges: string;
    readonly evaluation: string;
    constructor(files: owned<string[]>, edges: string, evaluation: string) {
        this.files = move(files);
        this.edges = edges;
        this.evaluation = evaluation;
    }

    describe(project: string, inputs: string[]): string {
        return `{"path":${quoted(project)},"references":${this.edges},"files":${listed(inputs)},"sdk":${this.evaluation}}`;
    }
}

// Installed folders are supplied by the shared package reader. Do not
// resolve npm names a second time or guess the package from its directory.
export class Providers {
    roots: string[];
    inputs: Set<string>;
    private pending: ProjectReference[];
    parts: Map<string, ProjectFiles>;
    sdk: Project | null;
    identities: Map<string, string>;

    constructor() {
        this.roots = [];
        this.inputs = new Set<string>();
        this.pending = [];
        this.parts = new Map<string, ProjectFiles>();
        this.sdk = null;
        this.identities = new Map<string, string>();
    }

    private scope(
        this: mut<Providers>,
        project: string,
        result: Project,
        references: ProjectReference[],
        files: owned<string[]>,
    ): void {
        let edges: string[] = [];
        for (const edge of references) {
            const target = realpathSync(edge.path);
            this.pending.push(new ProjectReference(target, edge.framework));
            edges.push(quoted(edge.framework + ":" + target));
        }
        this.parts.set(project, new ProjectFiles(move(files), listed(edges), result.evaluation));
    }

    private sourceProject(project: string): boolean {
        const folder = dirname(project);
        for (const root of this.roots) {
            if (folder === root) {
                return true;
            }
        }
        return false;
    }

    private expand(this: mut<Providers>, metadata: Inputs | null): Reference[] {
        let images: Reference[] = [];
        for (let i: uint32 = 0; i < this.pending.len(); i += 1) {
            const edge = this.pending[i];
            const project = edge.path;
            const key = edge.framework + ":" + project;
            if (this.parts.containsKey(key)) {
                continue;
            }
            let files: string[] = [];
            let references: ProjectReference[] = [];
            const selected = selectedPack(project, files, references, edge.framework, this.inputs);
            if (metadata !== null && !this.sourceProject(project)) {
                const origin = metadata.projects.get(project);
                if (origin === null) {
                    throw new Error("Missing " + project + " in " + metadata.manifest + ". Run dotnet restore");
                }
                images.push(new Reference(projectImage(selected.evaluation), origin, "compile"));
                for (const path of files) {
                    this.inputs.insert(path);
                }
            }
            this.scope(key, selected, references, move(files));
        }
        return move(images);
    }

    imports(this: mut<Providers>, inputs: mut<Inputs>): void {
        for (const edge of this.pending) {
            if (!inputs.projects.containsKey(edge.path)) {
                throw new Error("Missing " + edge.path + " in " + inputs.manifest + ". Run dotnet restore");
            }
        }
        const images = this.expand(inputs);
        for (const file of images) {
            inputs.files.push(file);
        }
        this.inputs.insert(inputs.manifest);
        for (const file of inputs.files) {
            this.inputs.insert(file.path);
        }
    }

    dependencies(this: mut<Providers>): void {
        this.expand(null);
    }

    select(this: mut<Providers>, project: string): Project {
        const cached = this.sdk;
        if (cached !== null) {
            return cached;
        }
        let references: ProjectReference[] = [];
        let parts: string[] = [];
        const selected = selectedPack(project, parts, references, null, this.inputs);
        if (framework(selected.root).len() === 0) {
            throw new Error("Expected SDK reference assemblies in " + selected.root);
        }
        const path = realpathSync(project);
        this.scope(targetFramework + ":" + path, selected, references, move(parts));
        this.sdk = selected;
        return selected;
    }

    source(this: mut<Providers>, path: string): void {
        let folder = "";
        for (const root of this.roots) {
            if (holds(root, path) && (folder.isEmpty() || holds(folder, root))) {
                folder = root;
            }
        }
        if (folder.isEmpty()) {
            return;
        }
        const file = join(folder, "package.json");
        const info = jsonOf(readFileSync(file, "utf8"));
        this.inputs.insert(file);
        const name = info.text("name") + "@" + info.text("version");
        remember(this.identities, name + "/" + within(folder, path), path);
    }
}

function remember(identities: mut<Map<string, string>>, key: string, file: string): void {
    const hash = content(readFileSync(file));
    if (identities.containsKey(key) && identities[key] !== hash) {
        throw new Error("Conflicting provider inputs for " + key);
    }
    identities.set(key, hash);
}
