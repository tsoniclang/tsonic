import { realpathSync } from "node:fs";
import { join as joinPath } from "node:path";
import { runtime } from "../reader/tool";
import type { Inputs } from "../reader/packages/record";
import { targetFramework } from "../reader/packages/sdk";
import { content } from "../reader/packages/digest";
import type { Reader } from "../reader/describe";
import { isFile } from "@command/package/sources";
import { jsonOf } from "@command/package/metadata";
import type { Question, Use } from "@command/project/question";
import { listed, quoted } from "@command/output/json";
import { holds } from "@command/settings/paths";
import { sourceReport } from "./inspection";
import { RawSources } from "./raw";
import type { ProjectFiles, Providers } from "./providers";

export function moduleKey(use: Use): string {
    return use.source === null ? use.specifier : "source/" + content(use.instance.toBytes()) + "/" + use.specifier;
}

function digit(code: uint8): uint8 {
    if (code >= 48 && code <= 57) {
        return code - 48;
    }
    if (code >= 65 && code <= 70) {
        return code - 55;
    }
    throw new Error("Invalid SDK reference image");
}

function decode(line: string, remaining: uint32): uint8[] {
    const text = line.toBytes();
    if (text.len() === 0 || text.len() % 2 !== 0 || text.len() / 2 > remaining) {
        throw new Error("Invalid or excessive SDK reference image");
    }
    let bytes: uint8[] = [];
    bytes.reserve(text.len() / 2);
    for (let i: uint32 = 0; i < text.len(); i += 2) {
        bytes.push((digit(text[i]) << 4) | digit(text[i + 1]));
    }
    return move(bytes);
}

// Project and file order is also the order of the inspector's images and export rows.
// A physical file can occur once in each of several project compilations.
class Graph {
    keys: string[];
    scopes: string[];
    paths: string[];
    folders: string[];
    owned: Map<string, uint32>;
    sources: Set<string>;
    imports: string[];
    installed: uint32;
    application: uint32;

    constructor(providers: Providers) {
        this.keys = [];
        this.scopes = [];
        this.paths = [];
        this.folders = [];
        this.owned = new Map<string, uint32>();
        this.sources = new Set<string>();
        this.imports = [];
        this.installed = 0;
        this.application = 0;
        for (const part of providers.parts) {
            if (part.value.folder !== null) {
                this.sources.insert(part.key);
            }
        }
    }

    add(this: mut<Graph>, project: string, folder: string, path: string): void {
        const key = project + "\u0000" + path;
        if (!this.owned.containsKey(key)) {
            this.owned.set(key, this.paths.len());
            this.paths.push(path);
            this.folders.push(folder);
        }
    }

    unit(this: mut<Graph>, key: string, project: ProjectFiles, start: uint32): void {
        let files: string[] = [];
        for (let i: uint32 = start; i < this.paths.len(); i += 1) {
            files.push(quoted(this.paths[i]));
        }
        this.keys.push(key);
        this.scopes.push(project.describe(key, files, this.sources));
    }

    index(providers: Providers, folder: string, path: string): uint32 {
        let index: uint32 | null = null;
        let supplied = false;
        for (const part of providers.parts) {
            const owner = part.value.folder;
            if (owner === null || owner !== folder) {
                continue;
            }
            supplied = true;
            const found = this.owned.get(part.key + "\u0000" + path);
            if (found !== null) {
                if (index !== null) {
                    throw new Error("Several SDK projects supply " + path);
                }
                index = found;
            }
        }
        if (!supplied) {
            index = this.owned.get(this.keys[0] + "\u0000" + path);
        }
        if (index === null) {
            throw new Error("Missing SDK Compile input " + path);
        }
        return index;
    }
}

function include(graph: mut<Graph>, project: ProjectFiles, generated: string, key: string): void {
    for (const file of project.files) {
        // A generated Compile item need not exist on the first build.
        if (!holds(generated, file)) {
            const path = realpathSync(file);
            if (!holds(generated, path)) {
                graph.add(key, project.folder ?? "", path);
            }
        }
    }
}

function collect(question: Question, providers: Providers, inputs: Inputs, generated: string): Graph {
    const key = targetFramework + ":" + realpathSync(inputs.project);
    const app = providers.parts.get(key);
    if (app === null) {
        throw new Error("Missing evaluated project for native imports");
    }
    let graph = new Graph(providers);
    include(graph, app, generated, key);
    graph.installed = graph.paths.len();
    let folders = new Set<string>();
    for (const part of providers.parts) {
        const folder = part.value.folder;
        if (folder !== null && !folder.isEmpty()) {
            folders.insert(folder);
        }
    }
    for (const use of question.uses) {
        const path = use.source;
        if (path !== null && !folders.contains(providers.packageRoot(path))) {
            graph.imports.push(quoted(path));
            graph.add(key, "", path);
        }
    }
    graph.application = graph.paths.len();
    // The support contract participates in binding but exports no provider names.
    graph.add(key, "", realpathSync(joinPath(runtime(), "sharing/Bounded.cs")));
    graph.unit(key, app, 0);
    for (const part of providers.parts) {
        const folder = part.value.folder;
        if (folder !== null && !folder.isEmpty()) {
            const start = graph.paths.len();
            include(graph, part.value, generated, part.key);
            graph.unit(part.key, part.value, start);
        }
    }
    return move(graph);
}

function inspect(inputs: Inputs, providers: mut<Providers>, graph: Graph, sources: mut<Sources>): string[] {
    const sdk = providers.sdk;
    const tool = sources.inspector;
    if (sdk === null || tool === null) {
        throw new Error("Missing source SDK");
    }
    for (const path of graph.paths) {
        providers.inputs.insert(path);
    }
    let request: string[] = [listed(graph.scopes), listed(graph.imports)];
    let seen = new Set<string>();
    let files = [...graph.paths];
    for (const file of inputs.files) {
        if (file.role === "compile" && seen.insert(file.path)) {
            request.push(file.path);
            files.push(file.path);
            sources.raw.references.push(file.path);
        }
    }
    providers.inputs.insert(tool);
    const lines = sourceReport(inputs.project, sdk.tools, tool, request.join("\u0000"), files);
    if (lines.len() !== graph.paths.len() + graph.keys.len() + 2) {
        throw new Error("Incomplete SDK source report");
    }
    return move(lines);
}

export class Sources {
    inspector: string | null;
    generated: string;
    preserveNames: boolean;
    extra: string[];
    raw: RawSources;

    constructor() {
        this.inspector = null;
        this.generated = "";
        this.preserveNames = false;
        this.extra = [];
        this.raw = new RawSources();
    }

    prepare(this: mut<Sources>, question: Question): void {
        for (const use of question.uses) {
            if (use.source !== null) {
                const tool = joinPath(runtime(), "inspection", "Fields.dll");
                if (!isFile(tool)) {
                    throw new Error("Missing " + tool + ". Reinstall the C# compiler.");
                }
                this.inspector = tool;
                return;
            }
        }
    }

    open(this: mut<Sources>, question: Question, inputs: Inputs, providers: mut<Providers>, reader: mut<Reader>): void {
        if (this.inspector === null) {
            return;
        }
        const graph = collect(question, providers, inputs, this.generated);
        const lines = inspect(inputs, providers, graph, this);
        const count = graph.keys.len();
        for (let i: uint32 = 0; i < count; i += 1) {
            const bytes = decode(lines[i], reader.assemblies.remaining);
            reader.assemblies.source(graph.keys[i], false, move(bytes));
        }
        if (!lines[count].isEmpty()) {
            const image = decode(lines[count], reader.assemblies.remaining);
            reader.assemblies.source(inputs.project, true, move(image));
        }
        this.raw.usings = jsonOf(lines[count + 1]).text("usings");
        const start = count + 2;
        for (let i: uint32 = 0; i < graph.application; i += 1) {
            const fields = lines[i + start].split("\t");
            if (!fields[0].isEmpty()) {
                this.raw.add(graph.paths[i], fields[0]);
            } else if (i >= graph.installed) {
                this.extra.push(graph.paths[i]);
            }
        }
        for (let i: uint32 = graph.application; i < graph.paths.len(); i += 1) {
            const owner = graph.folders[i];
            if (!owner.isEmpty()) {
                providers.source(owner, graph.paths[i]);
            }
        }
        for (const use of question.uses) {
            const path = use.source;
            if (path === null) {
                continue;
            }
            const space = moduleKey(use);
            const folder = providers.packageRoot(path);
            const index = graph.index(providers, folder, path);
            if (index < graph.application) {
                providers.source(folder, path);
            }
            const names = lines[index + start].split("\t");
            for (let j: uint32 = 1; j < names.len(); j += 1) {
                const name = names[j];
                if (name.isEmpty()) {
                    continue;
                }
                const fields = name.split(":");
                if (fields.len() !== 2 || fields[1].isEmpty()) {
                    throw new Error("Invalid SDK type evidence");
                }
                reader.assemblies.spellings.expose(space, fields[1], fields[0]);
            }
        }
    }
}
