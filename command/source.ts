import { realpathSync } from "node:fs";
import { join } from "node:path";
import { runtime } from "../libraries/tool";
import { inspectFields } from "../libraries/packages/assets";
import type { Inputs } from "../libraries/packages/record";
import { targetFramework } from "../libraries/packages/sdk";
import { content } from "../libraries/packages/digest";
import type { Reader } from "../libraries/describe";
import { jsonOf } from "@command/package/metadata";
import type { Question, Use } from "@command/project/question";
import { quoted } from "@command/output/json";
import { holds } from "@command/settings/paths";
import { ProjectFiles, type Providers } from "./providers";

export function moduleKey(use: Use): string {
    return use.source === null ? use.specifier : "source/" + content(use.instance.toBytes()) + "/" + use.specifier;
}

function digit(code: uint8): uint8 {
    if (code >= 48 && code <= 57) return code - 48;
    if (code >= 65 && code <= 70) return code - 55;
    throw new Error("Invalid SDK reference image");
}

function decode(line: string, remaining: uint32): uint8[] {
    const text = line.toBytes();
    if (text.count === 0 || text.count % 2 !== 0 || text.count / 2 > remaining) {
        throw new Error("Invalid or excessive SDK reference image");
    }
    let bytes: uint8[] = [];
    bytes.reserve(text.count / 2);
    for (let i: uint32 = 0; i < text.count; i += 2) bytes.add((digit(text[i]) << 4) | digit(text[i + 1]));
    return move(bytes);
}

// Project references have already been resolved to the restored compile
// images in Inputs. The inspector must not add the same references again.
function inspect(inputs: Inputs, providers: mut<Providers>, paths: string[]): string[] {
    const sdk = providers.sdk;
    if (sdk === null) throw new Error("Missing source SDK");
    const evaluation = jsonOf(sdk.evaluation);
    const properties = evaluation.object("Properties");
    if (properties === null) throw new Error("Missing source project properties");
    const target = properties.text("TargetPath");
    if (target.isEmpty) throw new Error("Missing source project output identity");
    let files: string[] = [];
    for (const path of paths) {
        providers.inputs.add(path);
        files.add(quoted(path));
    }
    const project = new ProjectFiles([], "[]", sdk.evaluation);
    let request: string[] = [project.describe(target, files)];
    let seen = new Set<string>();
    for (const file of inputs.files) if (file.role === "compile" && seen.add(file.path)) request.add(file.path);
    const tool = join(runtime(), "inspection", "Fields.dll");
    providers.inputs.add(tool);
    const lines = inspectFields(sdk.tools, "--sources", tool, [], [request.join("\u0000")]);
    if (lines.count !== 0 && lines[0] === "error") throw new Error(lines.join("\n"));
    if (lines.count !== paths.count + 1) throw new Error("Incomplete SDK source report");
    return move(lines);
}

export class Sources {
    active: boolean;
    generated: string;
    extra: string[];

    constructor() {
        this.active = false;
        this.generated = "";
        this.extra = [];
    }

    open(this: mut<Sources>, question: Question, inputs: Inputs, providers: mut<Providers>, reader: mut<Reader>): void {
        let active = false;
        for (const use of question.uses) if (use.source !== null) active = true;
        if (!active) return;
        this.active = true;
        const key = targetFramework + ":" + realpathSync(inputs.project);
        const project = providers.parts.get(key);
        if (project === null) throw new Error("Missing evaluated project for native imports");
        let paths: string[] = [];
        let files = new Map<string, uint32>();
        for (const file of project.files) {
            const path = realpathSync(file);
            if (holds(this.generated, path) || files.has(path)) continue;
            files.set(path, paths.count);
            paths.add(path);
        }
        for (const use of question.uses) {
            const path = use.source;
            if (path === null || files.has(path)) continue;
            files.set(path, paths.count);
            paths.add(path);
            providers.source(path);
            this.extra.add(path);
        }
        // LLD 6. TypeDef identities are local to this SDK compilation.
        // Do not expose the support types as exports of a source file.
        const bounded = realpathSync(join(runtime(), "sharing/Bounded.cs"));
        if (!files.has(bounded)) paths.add(bounded);
        const lines = inspect(inputs, providers, paths);
        const bytes = decode(lines[0], reader.assemblies.remaining);
        reader.assemblies.source(inputs.project, move(bytes));
        for (const use of question.uses) {
            const path = use.source;
            if (path === null) continue;
            const space = moduleKey(use);
            const names = lines[files[path] + 1];
            if (names.isEmpty) continue;
            for (const type of names.split("\t")) reader.assemblies.spellings.expose(space, type);
        }
    }
}
