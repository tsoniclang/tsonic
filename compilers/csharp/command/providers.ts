import { projectsAt } from "./setup";
import { selectedPack, ProjectReference, targetFramework, framework, type Project } from "../reader/packages/sdk";
import { holds } from "@command/settings/paths";
import { jsonOf, ObjectValue } from "@command/package/metadata";
import { readFileSync, realpathSync } from "node:fs";
import { dirname, join as joinPath, relative } from "node:path";
import { content } from "../reader/packages/digest";
import { projectImage } from "../reader/packages/assets";
import { Inputs, Reference } from "../reader/packages/record";
import { listed, quoted } from "@command/output/json";

// The part of an evaluation that `inspection/Fields.cs` reads. The rest, such as the times of the files, would make another
// question to the store without another answer.
const inspectedProperties: string[] = [
    "Nullable",
    "CheckForOverflowUnderflow",
    "TargetPath",
    "DisableTransitiveProjectReferences",
    "DefineConstants",
    "LangVersion",
];
const inspectedMetadata: string[] = ["Identity", "Alias", "Static"];

function fieldsOf(row: ObjectValue, names: string[]): string {
    let fields: string[] = [];
    for (const name of names) {
        fields.push(quoted(name) + ":" + quoted(row.text(name)));
    }
    return "{" + fields.join(",") + "}";
}

function inspectedPart(evaluation: string): string {
    const whole = jsonOf(evaluation);
    const properties = whole.object("Properties");
    const items = whole.object("Items");
    if (properties === null || items === null) {
        throw new Error("Incomplete SDK evaluation");
    }
    let usings: string[] = [];
    for (const row of items.list("Using")) {
        if (is<ObjectValue>(row)) {
            usings.push(fieldsOf(row, inspectedMetadata));
        }
    }
    return `{"Properties":${fieldsOf(properties, inspectedProperties)},"Items":{"Using":${listed(usings)}}}`;
}

export class ProjectFiles {
    readonly files: string[];
    readonly edges: string[];
    readonly folder: string | null;
    readonly evaluation: string;
    constructor(files: owned<string[]>, edges: owned<string[]>, evaluation: string, folder: string | null) {
        this.files = move(files);
        this.edges = move(edges);
        this.folder = folder;
        this.evaluation = evaluation;
    }

    describe(project: string, inputs: string[], sources: Set<string>): string {
        let references: string[] = [];
        for (const edge of this.edges) {
            if (sources.contains(edge)) {
                references.push(quoted(edge));
            }
        }
        return `{"path":${quoted(project)},"references":${listed(references)},"files":${listed(inputs)},"sdk":${inspectedPart(this.evaluation)}}`;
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
        project: ProjectReference,
        result: Project,
        references: ProjectReference[],
        files: owned<string[]>,
    ): void {
        let edges: string[] = [];
        for (const edge of references) {
            const target = realpathSync(edge.path);
            this.pending.push(new ProjectReference(target, edge.framework));
            edges.push(edge.framework + ":" + target);
        }
        const key = project.framework + ":" + project.path;
        const folder = this.sdk === null ? "" : this.sourceProject(project.path) ? dirname(project.path) : null;
        this.parts.set(key, new ProjectFiles(move(files), move(edges), result.evaluation, folder));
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
            this.scope(edge, selected, references, move(files));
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
        this.scope(new ProjectReference(path, targetFramework), selected, references, move(parts));
        this.sdk = selected;
        return selected;
    }

    packageRoot(path: string): string {
        let folder = "";
        for (const root of this.roots) {
            if (holds(root, path) && (folder.isEmpty() || holds(folder, root))) {
                folder = root;
            }
        }
        return folder;
    }

    requireProject(path: string): void {
        const folder = this.packageRoot(path);
        if (folder.isEmpty()) {
            return;
        }
        for (const part of this.parts) {
            const selected = part.value.folder;
            if (selected !== null && selected === folder) {
                return;
            }
        }
        const projects = projectsAt(folder);
        if (projects.len() !== 0) {
            throw new Error(
                "Missing provider reference. Run dotnet add reference " + projects[0] + " and dotnet restore.",
            );
        }
    }

    source(this: mut<Providers>, folder: string, path: string): void {
        this.inputs.insert(path);
        if (folder.isEmpty()) {
            return;
        }
        const file = joinPath(folder, "package.json");
        const info = jsonOf(readFileSync(file, "utf8"));
        this.inputs.insert(file);
        const name = info.text("name") + "@" + info.text("version");
        remember(this.identities, name + "/" + relative(folder, path).replaceAll("\\", "/"), path);
    }
}

function remember(identities: mut<Map<string, string>>, key: string, file: string): void {
    const hash = content(readFileSync(file));
    if (identities.containsKey(key) && identities[key] !== hash) {
        throw new Error("Conflicting provider inputs for " + key);
    }
    identities.set(key, hash);
}
