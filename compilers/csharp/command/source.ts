import { realpathSync } from "node:fs";
import { join as joinPath } from "node:path";
import { runtime } from "../reader/tool";
import { inspectFields } from "../reader/packages/assets";
import type { Inputs } from "../reader/packages/record";
import { targetFramework } from "../reader/packages/sdk";
import { content } from "../reader/packages/digest";
import type { Reader } from "../reader/describe";
import { isFile } from "@command/package/sources";
import { jsonOf } from "@command/package/metadata";
import type { Question, Use } from "@command/project/question";
import { listed, quoted } from "@command/output/json";
import { holds } from "@command/settings/paths";
import { RawSources } from "./raw";
import { ProjectFiles, type Providers } from "./providers";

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

// Project references have already been resolved to the restored compile
// images in Inputs. The inspector must not add the same references again.
function inspect(
    inputs: Inputs,
    providers: mut<Providers>,
    paths: string[],
    imports: string[],
    sources: mut<Sources>,
): string[] {
    const sdk = providers.sdk;
    const tool = sources.inspector;
    if (sdk === null || tool === null) {
        throw new Error("Missing source SDK");
    }
    const evaluation = jsonOf(sdk.evaluation);
    const properties = evaluation.object("Properties");
    if (properties === null) {
        throw new Error("Missing source project properties");
    }
    const target = properties.text("TargetPath");
    if (target.isEmpty()) {
        throw new Error("Missing source project output identity");
    }
    let files: string[] = [];
    for (const path of paths) {
        providers.inputs.insert(path);
        files.push(quoted(path));
    }
    const project = new ProjectFiles([], "[]", sdk.evaluation);
    let request: string[] = [project.describe(target, files), listed(imports)];
    let seen = new Set<string>();
    for (const file of inputs.files) {
        if (file.role === "compile" && seen.insert(file.path)) {
            request.push(file.path);
            sources.raw.references.push(file.path);
        }
    }
    providers.inputs.insert(tool);
    const lines = inspectFields(sdk.tools, "--sources", tool, [], [request.join("\u0000")]);
    if (lines.len() !== 0 && lines[0] === "error") {
        throw new Error(lines.join("\n"));
    }
    if (lines.len() !== paths.len() + 3) {
        throw new Error("Incomplete SDK source report");
    }
    return move(lines);
}

export class Sources {
    inspector: string | null;
    generated: string;
    extra: string[];
    raw: RawSources;

    constructor() {
        this.inspector = null;
        this.generated = "";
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
        const key = targetFramework + ":" + realpathSync(inputs.project);
        const project = providers.parts.get(key);
        if (project === null) {
            throw new Error("Missing evaluated project for native imports");
        }
        let paths: string[] = [];
        let files = new Map<string, uint32>();
        for (const file of project.files) {
            // An explicit generated Compile item need not exist on the first build.
            if (holds(this.generated, file)) {
                continue;
            }
            const path = realpathSync(file);
            if (holds(this.generated, path) || files.containsKey(path)) {
                continue;
            }
            files.set(path, paths.len());
            paths.push(path);
        }
        let imports: string[] = [];
        const installed = paths.len();
        for (const use of question.uses) {
            const path = use.source;
            if (path === null) {
                continue;
            }
            imports.push(quoted(path));
            if (files.containsKey(path)) {
                continue;
            }
            files.set(path, paths.len());
            paths.push(path);
            providers.source(path);
        }
        // LLD 6. TypeDef identities are local to this SDK compilation.
        // Do not expose the support types as exports of a source file.
        const bounded = realpathSync(joinPath(runtime(), "sharing/Bounded.cs"));
        if (!files.containsKey(bounded)) {
            paths.push(bounded);
        }
        const lines = inspect(inputs, providers, paths, imports, this);
        const bytes = decode(lines[0], reader.assemblies.remaining);
        reader.assemblies.source(inputs.project, false, move(bytes));
        if (!lines[1].isEmpty()) {
            const image = decode(lines[1], reader.assemblies.remaining);
            reader.assemblies.source(inputs.project, true, move(image));
        }
        this.raw.usings = jsonOf(lines[2]).text("usings");
        for (let i: uint32 = 0; i < paths.len(); i += 1) {
            const fields = lines[i + 3].split("\t");
            if (!fields[0].isEmpty()) {
                this.raw.add(paths[i], fields[0]);
            } else if (i >= installed && paths[i] !== bounded) {
                this.extra.push(paths[i]);
            }
        }
        for (const use of question.uses) {
            const path = use.source;
            if (path === null) {
                continue;
            }
            const space = moduleKey(use);
            const names = lines[files[path] + 3].split("\t");
            for (let j: uint32 = 1; j < names.len(); j += 1) {
                if (!names[j].isEmpty()) {
                    reader.assemblies.spellings.expose(space, names[j]);
                }
            }
        }
    }
}
