import { selectedPack, ProjectReference, targetFramework, framework, type Project } from "../libraries/packages/sdk";
import { className } from "../src/layout/platform";
import { holds, within } from "@command/settings/paths";
import { jsonOf } from "@command/package/metadata";
import type { Output } from "@command/output/output";
import { readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { content } from "../libraries/packages/digest";
import { Inputs } from "../libraries/packages/record";
import { Native } from "../libraries/native";
import { listed, quoted } from "@command/output/json";
import { projectsAt } from "./setup";

// Installed folders are supplied by the shared package reader. Do not
// resolve npm names a second time or guess the package from its directory.
export class Providers {
    roots: string[];
    compile: string[];
    evaluations: string[];
    private pending: ProjectReference[];
    private paths: Map<string, string>;
    private packages: Map<string, string>;
    private projects: Set<string>;
    sdk: Project | null;
    private restored: Inputs | null;
    sources: Native;
    identities: Map<string, string>;

    constructor() {
        this.roots = [];
        this.compile = [];
        this.evaluations = [];
        this.pending = [];
        this.paths = new Map<string, string>();
        this.packages = new Map<string, string>();
        this.projects = new Set<string>();
        this.sdk = null;
        this.restored = null;
        this.sources = new Native();
        this.identities = new Map<string, string>();
    }

    private scope(this: mut<Providers>, project: string, result: Project, references: ProjectReference[], files: string[]): void {
        let edges: string[] = [];
        for (const edge of references) {
            const target = realpathSync(edge.path);
            this.pending.add(new ProjectReference(target, edge.framework));
            edges.add(quoted(edge.framework + ":" + target));
        }
        let inputs: string[] = [];
        for (const path of files) inputs.add(quoted(realpathSync(path)));
        this.evaluations.add(`{"path":${quoted(project)},"references":${listed(edges)},"files":${listed(inputs)},"sdk":${result.evaluation}}`);
    }

    dependencies(this: mut<Providers>, output: mut<Output>): void {
        for (let i: uint32 = 0; i < this.pending.count; i += 1) {
            const edge = this.pending[i];
            const project = edge.path;
            const key = edge.framework + ":" + project;
            if (!this.projects.add(key)) continue;
            let parts: string[] = [];
            let references: ProjectReference[] = [];
            const provider = selectedPack(project, parts, references, edge.framework);
            this.scope(key, provider, references, parts);
            for (const part of parts) this.compile.add(part);
            output.uses(project);
        }
    }

    select(this: mut<Providers>, project: string): string {
        const cached = this.sdk;
        if (cached !== null) return cached.root;
        let references: ProjectReference[] = [];
        let parts: string[] = [];
        const selected = selectedPack(project, parts, references, null);
        if (framework(selected.root).count === 0) throw new Error("Expected SDK reference assemblies in " + selected.root);
        const path = realpathSync(project);
        this.projects.add(targetFramework + ":" + path);
        this.scope(targetFramework + ":" + path, selected, references, parts);
        for (const part of parts) this.compile.add(part);
        this.sdk = selected;
        return selected.root;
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
            const root = this.select(found[0]);
            this.restored = new Inputs(root, found[0]);
        }
        const inputs: borrow<Inputs | null> = this.restored;
        if (inputs === null) throw new Error("Missing assets");
        output.uses(inputs.manifest);
        this.sources.provider(inputs, project);
    }

    private checkNamespace(this: mut<Providers>, file: string, name: string): string {
        if (name.isEmpty) throw new Error("Missing npm package name for " + file);
        const plain = name.startsWith("@") ? name.slice(name.start.next() ?? name.end, name.end) : name;
        let parts: string[] = [];
        for (const part of plain.split("/")) parts.add(className(part));
        const space = parts.join(".");
        const previous = this.packages.get(space);
        if (previous !== null && previous !== name) throw new Error(`Packages ${previous} and ${name} both use namespace ${space}`);
        this.packages.set(space, name);
        return space;
    }

    root(this: mut<Providers>, app: string, file: string, output: mut<Output>): string {
        const manifest = join(app, "package.json");
        output.uses(manifest);
        return this.checkNamespace(file, jsonOf(readFileSync(manifest, "utf8")).text("name"));
    }

    use(this: mut<Providers>, app: string, path: string, output: mut<Output>): string {
        const file = realpathSync(path);
        const seen = this.paths.get(file);
        if (seen !== null) return seen;
        const folder = this.owner(file);
        const projects = projectsAt(folder);
        if (projects.count !== 1) throw new Error("Expected one provider .csproj in " + folder);
        const project = realpathSync(projects[0]);
        const manifest = join(folder, "package.json");
        const packageInfo = jsonOf(readFileSync(manifest, "utf8"));
        const name = packageInfo.text("name") + "@" + packageInfo.text("version");
        if (this.projects.add(targetFramework + ":" + project)) {
            this.check(app, project, output);
            let parts: string[] = [];
            let references: ProjectReference[] = [];
            const provider = selectedPack(project, parts, references, null);
            this.scope(targetFramework + ":" + project, provider, references, parts);
            for (const part of parts) {
                this.compile.add(part);
                this.remember(name + "/" + within(folder, part), part);
            }
            output.uses(manifest);
            output.uses(project);
            this.remember(name + "/" + within(folder, project), project);
        }
        this.remember(name + "/" + within(folder, file), file);
        const space = this.checkNamespace(file, packageInfo.text("name"));
        this.paths.set(file, space);
        return space;
    }

    private remember(this: mut<Providers>, key: string, file: string): void {
        const hash = content(readFileSync(file));
        if (this.identities.has(key) && this.identities[key] !== hash) throw new Error("Conflicting provider inputs for " + key);
        this.identities.set(key, hash);
    }
}
