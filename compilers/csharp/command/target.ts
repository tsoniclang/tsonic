import { internalCode } from "../src/selection/diagnostic";
import { rawDigest, type RawSources } from "./raw";
import { manifestText } from "./manifest";
import type { NativeSlots } from "@index";
import type { InputBytes } from "@platform/input";
import type { Assembly } from "@program/rows/program";
import { selectName } from "../src/selection/public/exports";
import { jsonOf } from "@command/package/metadata";
import { isFile } from "@command/package/sources";
import { readFileSync } from "node:fs";
import { Output } from "@command/output/output";
import { installed } from "@command/package/npm";
import { projectReady, setup } from "./setup";
import { Answer } from "@command/project/answer";
import { Plan } from "@command/project/plan";
import { Question } from "@command/project/question";
import { Fields } from "@command/settings/fields";
import { Installed, Target } from "@command/target";
import { local, metadata } from "./native";
import { Refusal } from "@program/targets/refusal";
import { selectProgram } from "../src/selection/modules";
import { createOptions } from "../src/index";
import { CSharpProject, emitProject } from "../src/project/emission";
import { program as identity, runtime } from "../reader/tool";
import { join, relative } from "node:path";
import { input } from "../reader/bytes";
import { imageTargets } from "./images";
import { buildLine } from "./build";
import { References } from "./describe";
import { configure } from "./settings";

export class CSharp implements Target {
    private references: References;
    private classLibrary: boolean;

    constructor() {
        this.references = new References();
        this.classLibrary = false;
    }

    name(): string {
        return "csharp";
    }
    program(): string {
        return identity();
    }
    sourceEnding(): string {
        return ".cs";
    }
    slots(): NativeSlots | null {
        return null;
    }
    input(content: owned<uint8[]>): InputBytes {
        return input(move(content));
    }
    configure(this: mut<CSharp>, own: mut<Fields>, plan: mut<Plan>): void {
        configure(own, plan);
        this.references.sources.generated = plan.output;
        this.classLibrary = plan.entries.len() !== 0;
    }
    installed(folder: string, application: boolean): Installed[] {
        return installed(folder, application);
    }
    describe(this: mut<CSharp>, question: Question, answer: mut<Answer>): void {
        this.references.describe(question, answer, this.classLibrary);
    }

    emit(this: mut<CSharp>, assembly: mut<Assembly>, plan: Plan, output: mut<Output>): void {
        const owner = projectReady(plan.folder, this.classLibrary, this.references.providers, output);
        if (owner === null) {
            return;
        }
        let options = createOptions();
        options.nativeSources = this.references.sources.inspector !== null;
        options.test = plan.test;
        options.styleNames = plan.styleNames;
        this.references.sources.preserveNames = !options.styleNames;
        options.sourceRoot = relative(join(plan.output, "generated"), plan.folder).replaceAll("\\", "/") + "/";
        for (const entry of plan.entries) {
            const issue = selectName(assembly.program, options, entry.module, entry.name);
            if (issue !== null) {
                report(issue, output);
                return;
            }
        }
        if (plan.entries.len() !== 0) {
            const path = join(plan.folder, "package.json");
            if (isFile(path)) {
                const packageInfo = jsonOf(readFileSync(path, "utf8"));
                const name = packageInfo.text("name");
                if (!name.isEmpty()) {
                    options.identity = name;
                }
                output.uses(path);
            }
        }
        for (const module of this.references.modules) {
            for (const row of module.items) {
                if (row.link.sites === 0) {
                    continue;
                }
                options.markers.set(row.id, row.link.owner);
                options.sites.set(row.id, row.link.sites);
            }
        }
        const selection = selectProgram(assembly, options);
        if (is<Refusal>(selection)) {
            report(selection, output);
            return;
        }
        metadata(this.references.modules, options.names);
        if (!local(assembly.program, selection, this.references.providers, options.names, output)) {
            return;
        }
        for (const path of this.references.providers.inputs) {
            output.uses(path);
        }
        const emission = emitProject(assembly.program, options, selection);
        const refused = emission.diagnostic;
        if (refused !== null) {
            report(refused, output);
        }
        const project: borrow<CSharpProject | null> = emission.project;
        if (project === null) {
            return;
        }
        const digest = rawDigest(project);
        const extra: borrow<string[]> = this.references.sources.extra;
        const raw: borrow<RawSources> = this.references.sources.raw;
        if (!raw.usings.isEmpty()) {
            output.text("generated/RawUsings.cs", raw.usings);
        }
        const targets =
            !options.styleNames ||
            raw.files.len() !== 0 ||
            extra.len() !== 0 ||
            options.names.images.len() !== 0 ||
            digest !== null;
        if (targets) {
            output.text(
                "Tsonic.targets",
                imageTargets(options.names.images, digest, this.references.sources, plan.output, owner),
            );
        }
        write(project, this.references, output, targets ? join(plan.output, "Tsonic.targets") : null);
    }

    setup(): string {
        return setup(false) + "\nFor a library use dotnet new classlib and remove Class1.cs instead.";
    }
    handbook(): string {
        return "csharp";
    }
}

function write(project: CSharpProject, refs: References, output: mut<Output>, targets: string | null): void {
    for (const file of project.files) {
        output.text(file.path, file.text);
    }
    for (const name of project.runtime) {
        output.copy("runtime/" + name, join(runtime(), name));
    }
    output.text("manifest.json", manifestText(project, refs, identity()));
    output.next(buildLine(targets));
}

function report(refused: Refusal, output: mut<Output>): void {
    const site = refused.site;
    if (refused.code === internalCode) {
        if (site === null) {
            output.fail(refused.message);
        } else {
            output.fail(`${refused.message} at ${site.instance}/${site.source} (offset ${site.start})`);
        }
    } else if (site === null) {
        output.refuse(refused.code, refused.message);
    } else {
        output.refuseAt(site.instance, site.source, site.start, refused.code, refused.message);
    }
}
