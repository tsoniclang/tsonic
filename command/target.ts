import type { FailurePlan } from "@program/targets/selection/failure";
import { Reports } from "../src/selection/runtime/reports";
import type { BrokerPlan } from "@program/targets/selection/wait";
import { BrokerEntries } from "../src/selection/runtime/executor";
import { internalCode } from "../src/selection/diagnostic";
import { rawDigest } from "./raw";
import { manifestText } from "./manifest";
import type { InputBytes } from "@platform/input";
import type { Program } from "@program/rows/program";
import { selectName } from "../src/selection/exports";
import { jsonOf } from "@command/package/metadata";
import { isFile } from "@command/package/sources";
import { readFileSync } from "node:fs";
import { content } from "../libraries/packages/digest";
import { Output } from "@command/output/output";
import { installed } from "@command/package/npm";
import { projectReady, setup } from "./setup";
import { Answer } from "@command/project/answer";
import { Plan } from "@command/project/plan";
import { Question } from "@command/project/question";
import { Fields } from "@command/settings/fields";
import { Installed, Target } from "@command/target";
import { local, metadata, NativeFiles } from "./native";
import { Refusal } from "@program/targets/refusal";
import { selectProgram } from "../src/selection/modules";
import { createOptions } from "../src/index";
import { CSharpProject, emitProject } from "../src/project/emission";
import { program as identity, runtime } from "../libraries/tool";
import { join, relative } from "node:path";
import { input } from "../libraries/bytes";
import { imageTargets } from "./images";
import { buildLine } from "./build";
import { References } from "./describe";
import { configure } from "./settings";

export class CSharp implements Target {
    private references: References;
    private classLibrary: boolean;

    constructor() { this.references = new References(); this.classLibrary = false; }

    name(): string { return "csharp"; }
    program(): string { return identity(); }
    ending(): string { return ".cs"; }
    sourceEnding(): string { return ".cs"; }
    input(content: owned<uint8[]>): InputBytes { return input(move(content)); }
    configure(this: mut<CSharp>, own: mut<Fields>, plan: mut<Plan>): void {
        configure(own, plan);
        this.classLibrary = plan.entries.count !== 0;
    }
    installed(folder: string, application: boolean): Installed[] { return installed(folder, application); }
    describe(this: mut<CSharp>, question: Question, answer: mut<Answer>): void { this.references.describe(question, answer, this.classLibrary); }

    emit(this: mut<CSharp>, program: Program, plan: Plan, output: mut<Output>): void {
        if (!projectReady(plan.folder, this.classLibrary, this.references.providers, output)) return;
        let options = createOptions();
        const failure: borrow<FailurePlan | null> = plan.failure;
        if (failure !== null) options.reports = new Reports(program, failure);
        const broker: borrow<BrokerPlan | null> = plan.broker;
        if (broker !== null) options.broker = new BrokerEntries(broker);
        options.events = plan.events;
        options.test = plan.test;
        options.sourceRoot = relative(join(plan.output, "generated"), plan.folder).replaceAll("\\", "/") + "/";
        if (!readerFiles(options.reader, output)) return;
        for (const entry of plan.entries) {
            const issue = selectName(program, options, entry.module, entry.name);
            if (issue !== null) {
                report(issue, output);
                return;
            }
        }
        if (plan.entries.count !== 0) {
            const path = join(plan.folder, "package.json");
            if (isFile(path)) {
                const packageInfo = jsonOf(readFileSync(path, "utf8"));
                const name = packageInfo.text("name");
                if (!name.isEmpty) options.identity = name;
                output.uses(path);
            }
        }
        options.digest = fingerprint;
        for (const module of this.references.modules) {
            for (const row of module.items) {
                if (row.link.sites === 0) continue;
                options.markers.set(row.id, row.link.owner);
                options.sites.set(row.id, row.link.sites);
            }
        }
        const selection = selectProgram(program, options);
        if (is<Refusal>(selection)) {
            report(selection, output);
            return;
        }
        metadata(this.references.modules, options.names);
        const issue = this.references.requests(program, plan.folder, this.classLibrary, options.names);
        if (issue !== null) { report(issue, output); return; }
        const files = new NativeFiles(plan, selection, options.identity);
        let checks = local(program, files, this.references.providers, options.names, output);
        if (checks === null) return;
        for (const path of this.references.providers.inputs) output.uses(path);
        const emission = emitProject(program, options, selection);
        const refused = emission.diagnostic;
        if (refused !== null) report(refused, output);
        const project: borrow<CSharpProject | null> = emission.project;
        if (project === null) return;
        checks.operations(program, project);
        if (!checks.check(program, options.names, this.references.providers, output)) return;
        const digest = rawDigest(project);
        const targets = options.names.images.count !== 0 || digest !== null;
        if (targets) imageTargets(options.names.images, digest, output);
        write(project, this.references, output, targets ? join(plan.output, "Tsonic.targets") : null);
    }

    setup(): string { return setup(false) + "\nFor a library use dotnet new classlib and remove Class1.cs instead."; }
    handbook(): string { return "csharp"; }
}

function write(project: CSharpProject, refs: References, output: mut<Output>, targets: string | null): void {
    for (const file of project.files) output.text(file.path, file.text);
    for (const name of project.runtime) output.copy("runtime/" + name, join(runtime(), name));
    output.text("manifest.json", manifestText(project, refs, identity()));
    output.next(buildLine(targets));
}

function report(refused: Refusal, output: mut<Output>): void {
    const site = refused.site;
    if (refused.code === internalCode) {
        if (site === null) output.fail(refused.message);
        else output.fail(`${refused.message} at ${site.instance}/${site.source} (offset ${site.start})`);
    } else if (site === null) output.refuse(refused.code, refused.message);
    else output.refuseAt(site.instance, site.source, site.start, refused.code, refused.message);
}

function fingerprint(text: string): string { return content(text.toBytes()); }

function readerFiles(files: mut<string[]>, output: mut<Output>): boolean {
    const index = join(runtime(), "reader", "files.txt");
    if (isFile(index)) {
        output.uses(index);
        for (const name of readFileSync(index, "utf8").split("\n")) {
            if (name.isEmpty) continue;
            if (!name.endsWith(".cs") || name.startsWith("/") || name.contains("..") || name.contains("\\") || name.contains(":")) {
                output.refuse("CSHARP_PROJECT", "Invalid pattern reader inventory at " + index + ". Reinstall the C# command or prepare TSONIC_CSHARP_RUNTIME again.");
                return false;
            }
            const source = join(runtime(), name);
            if (!isFile(source)) {
                output.refuse("CSHARP_PROJECT", "Missing pattern source " + source + ". Reinstall the C# command or prepare TSONIC_CSHARP_RUNTIME again.");
                return false;
            }
            files.add(name);
        }
    }
    return true;
}
