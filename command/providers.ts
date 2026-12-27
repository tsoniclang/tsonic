import { selectedPack, ProjectReference, targetFramework, framework, type Project } from "../libraries/packages/sdk";
import { className } from "../src/layout/platform";
import { holds, within } from "@command/settings/paths";
import { jsonOf } from "@command/package/metadata";
import type { Output } from "@command/output/output";
import { readFileSync, realpathSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { content } from "../libraries/packages/digest";
import { projectImage } from "../libraries/packages/assets";
import { Inputs, Reference } from "../libraries/packages/record";
import { Native } from "../libraries/native";
import { listed, quoted } from "@command/output/json";
import { projectsAt, projectCode, projectIssue } from "./setup";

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
    private paths: Map<string, string>;
    private packages: Map<string, string>;
    parts: Map<string, ProjectFiles>;
    private suppliers: Set<string>;
    sdk: Project | null;
    private restored: Inputs | null;
    sources: Native;
    identities: Map<string, string>;

    constructor() {
        this.roots = [];
        this.inputs = new Set<string>();
        this.pending = [];
        this.paths = new Map<string, string>();
        this.packages = new Map<string, string>();
        this.parts = new Map<string, ProjectFiles>();
        this.suppliers = new Set<string>();
        this.sdk = null;
        this.restored = null;
        this.sources = new Native();
        this.identities = new Map<string, string>();
    }

    private scope(this: mut<Providers>, project: string, result: Project, references: ProjectReference[], files: owned<string[]>): void {
        let edges: string[] = [];
        for (const edge of references) {
            const target = realpathSync(edge.path);
            this.pending.add(new ProjectReference(target, edge.framework));
            edges.add(quoted(edge.framework + ":" + target));
        }
        this.parts.set(project, new ProjectFiles(move(files), listed(edges), result.evaluation));
    }

    private sourceProject(project: string): boolean {
        const folder = dirname(project);
        for (const root of this.roots) if (folder === root) return true;
        return false;
    }

    private expand(this: mut<Providers>, metadata: Inputs | null): Reference[] {
        let images: Reference[] = [];
        for (let i: uint32 = 0; i < this.pending.count; i += 1) {
            const edge = this.pending[i];
            const project = edge.path;
            const key = edge.framework + ":" + project;
            if (this.parts.has(key)) continue;
            let files: string[] = [];
            let references: ProjectReference[] = [];
            const selected = selectedPack(project, files, references, edge.framework, this.inputs);
            if (metadata !== null && !this.sourceProject(project)) {
                const origin = metadata.projects.get(project);
                if (origin === null) throw new Error("Missing " + project + " in " + metadata.manifest + ". Run dotnet restore");
                images.add(new Reference(projectImage(selected.evaluation), origin, "compile"));
                for (const path of files) this.inputs.add(path);
            }
            this.scope(key, selected, references, move(files));
        }
        return move(images);
    }

    imports(this: mut<Providers>, inputs: mut<Inputs>): void {
        for (const edge of this.pending) {
            if (!inputs.projects.has(edge.path)) throw new Error("Missing " + edge.path + " in " + inputs.manifest + ". Run dotnet restore");
        }
        const images = this.expand(inputs);
        for (const file of images) inputs.files.add(file);
        this.inputs.add(inputs.manifest);
        for (const file of inputs.files) this.inputs.add(file.path);
    }

    dependencies(this: mut<Providers>): void {
        this.expand(null);
    }

    select(this: mut<Providers>, project: string): Project {
        const cached = this.sdk;
        if (cached !== null) return cached;
        let references: ProjectReference[] = [];
        let parts: string[] = [];
        const selected = selectedPack(project, parts, references, null, this.inputs);
        if (framework(selected.root).count === 0) throw new Error("Expected SDK reference assemblies in " + selected.root);
        const path = realpathSync(project);
        this.scope(targetFramework + ":" + path, selected, references, move(parts));
        this.sdk = selected;
        return selected;
    }

    record(this: mut<Providers>, inputs: owned<Inputs>): void {
        this.restored = move(inputs);
    }

    private owner(path: string): string {
        let best = "";
        for (const folder of this.roots) {
            if (holds(folder, path) && holds(best, folder)) best = folder;
        }
        if (best.isEmpty) throw new Error("No installed package owns " + path);
        return best;
    }

    private check(this: mut<Providers>, app: string, project: string, output: mut<Output>): void {
        if (this.restored === null) {
            const found = projectsAt(app);
            if (found.count !== 1) throw new Error("Expected one SDK project in " + app);
            const sdk = this.select(found[0]);
            this.restored = new Inputs(sdk, found[0]);
        }
        const inputs: borrow<Inputs | null> = this.restored;
        if (inputs === null) throw new Error("Missing assets");
        output.uses(inputs.manifest);
        const reason = inputs.missing(project);
        if (!reason.isEmpty) throw new Error(reason);
    }

    checkNamespace(this: mut<Providers>, file: string, name: string): string {
        if (name.isEmpty) throw new Error("Missing npm package name for " + file + ". Set the package name in package.json.");
        const plain = name.startsWith("@") ? name.slice(name.start.next() ?? name.end, name.end) : name;
        let parts: string[] = [];
        for (const part of plain.split("/")) parts.add(className(part));
        const space = parts.join(".");
        const previous = this.packages.get(space);
        if (previous !== null && previous !== name) throw new Error(`Packages ${previous} and ${name} both use namespace ${space}`);
        this.packages.set(space, name);
        return space;
    }

    use(this: mut<Providers>, app: string, path: string, output: mut<Output>): string | null {
        const file = realpathSync(path);
        const seen = this.paths.get(file);
        if (seen !== null) return seen;
        const folder = this.owner(file);
        const projects = projectsAt(folder);
        if (projects.count !== 1) {
            output.refuse("CSHARP_PROJECT", "Expected one provider .csproj in " + folder);
            return null;
        }
        const project = realpathSync(projects[0]);
        const manifest = join(folder, "package.json");
        const packageInfo = jsonOf(readFileSync(manifest, "utf8"));
        const name = packageInfo.text("name") + "@" + packageInfo.text("version");
        if (this.suppliers.add(project)) {
            const key = targetFramework + ":" + project;
            try {
                this.check(app, project, output);
                if (!this.parts.has(key)) {
                    let files: string[] = [];
                    let references: ProjectReference[] = [];
                    const provider = selectedPack(project, files, references, null, this.inputs);
                    this.scope(key, provider, references, move(files));
                }
            } catch (error) {
                output.refuse(projectCode(error.message), project + " " + projectIssue(error.message));
                return null;
            }
            for (const part of this.parts[key].files) {
                this.inputs.add(part);
                remember(this.identities, name + "/" + relative(folder, part).replaceAll("\\", "/"), part);
            }
            output.uses(manifest);
            output.uses(project);
            remember(this.identities, name + "/" + within(folder, project), project);
        }
        remember(this.identities, name + "/" + within(folder, file), file);
        const space = this.checkNamespace(file, packageInfo.text("name"));
        this.paths.set(file, space);
        return space;
    }
}

function remember(identities: mut<Map<string, string>>, key: string, file: string): void {
    const hash = content(readFileSync(file));
    if (identities.has(key) && identities[key] !== hash) throw new Error("Conflicting provider inputs for " + key);
    identities.set(key, hash);
}
