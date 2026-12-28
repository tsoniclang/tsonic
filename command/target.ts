// The target `mojo`.
import { Id } from "@base/identity/id";
import type { ModuleKey } from "@source/project";
import type { InputBytes } from "@platform/input";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { BrokerPlan } from "@program/targets/selection/wait";
import { Output } from "@command/output/output";
import { shown } from "@command/package/sources";
import { Answer } from "@command/project/answer";
import { Entry, Plan } from "@command/project/plan";
import { Question } from "@command/project/question";
import { Fields } from "@command/settings/fields";
import { installed } from "@command/package/npm";
import { Installed, Target } from "@command/target";
import { arch, platform } from "node:os";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { createOptions, selectName } from "../src/index";
import { Refusal } from "@program/targets/refusal";
import { emitSelected, MojoProject } from "../src/project/emission";
import { OutputOrder, selectForOutput } from "../src/selection/exports";
import { MojoOptions } from "../src/selection/options";
import { Descriptions, PackageIdentity, Reader } from "../libraries/describe";
import { input } from "../libraries/bytes";
import { pinned } from "../libraries/standard";
import { program, runtime } from "../libraries/tool";
import { buildLine } from "./build";
import { describe } from "./describe";
import { moduleLinks } from "./modules";
import { link, supplied } from "./links";
import { manifestText } from "./manifest";
import { readExports } from "@command/settings/exports";

export class Mojo implements Target {
    private reader: Reader;
    private descriptions: Descriptions | null;

    constructor() { this.reader = new Reader(); this.descriptions = null; }

    name(): string { return "mojo"; }
    program(): string { return program(); }
    sourceEnding(): string { return ".mojo"; }
    ending(): string { return this.sourceEnding(); }
    input(content: owned<uint8[]>): InputBytes { return input(move(content)); }
    configure(this: mut<Mojo>, own: mut<Fields>, plan: mut<Plan>): void {
        const system = platform();
        const cpu = arch();
        if (system === "linux" && cpu === "x64") plan.system("linux");
        else if (system === "darwin" && cpu === "arm64") plan.system("macos");
        plan.requestExecutor("@tsonic/mojo");
        readExports(own, plan);
    }

    installed(folder: string, application: boolean): Installed[] {
        return installed(folder, application);
    }

    describe(this: mut<Mojo>, question: Question, answer: mut<Answer>): void { this.descriptions = describe(this.reader, question, answer); }

    emit(this: mut<Mojo>, program: Program, plan: Plan, output: mut<Output>): void {
        let declarations = replace(this.descriptions, null);
        if (declarations === null) return output.refuse("MOJO_LINK", "Missing Mojo installation for this program");
        const modules = moduleLinks(program, declarations, this.reader, output);
        if (output.refusals.count > 0) return;
        for (const path of this.reader.inputs) output.uses(path);
        for (const root of this.reader.roots) {
            if (plan.nativeFolder(root.key) !== root.value.path) {
                return output.refuse("MOJO_LINK", `The source root for ${root.key} differs from its provider folder`);
            }
            output.link(root.value.name.split(".").join("/"), root.key);
        }
        let options = createOptions();
        options.test = plan.test;
        for (const entry of plan.entries) select(program, entry, options, output);
        if (output.refusals.count > 0) return;
        const broker: borrow<BrokerPlan | null> = plan.broker;
        const idle = broker === null ? null : broker.idle;
        const selection = selectForOutput(program, options.entries, plan.failure, plan.executor, idle);
        if (is<Refusal>(selection)) return output.refuse(selection.code, selection.message);
        const order = new OutputOrder(program, selection);
        supplied(program, order, options, this.reader, modules);
        const archives = link(program, order, plan, options, output);
        if (output.refusals.count > 0) return;
        const emission = emitSelected(program, order, options, plan.failure, plan.executor, idle);
        const refused = emission.diagnostic;
        if (refused !== null) {
            const site = refused.site;
            if (site === null) output.refuse(refused.code, refused.message);
            else output.refuseAt(site.instance, site.source, site.start, refused.code, refused.message);
        }
        const project: borrow<MojoProject | null> = emission.project;
        if (project !== null) write(project, output, plan.output, this.reader.packages, archives);
    }

    setup(): string {
        return `pixi init -c https://conda.modular.com/max/ -c conda-forge
pixi add "mojo==${pinned}"
pixi run mojo --version
npm init -y
npm install --save-dev tsonic @tsonic/mojo
npm install @tsonic/globals-mojo @tsonic/node-mojo
npx tsonic new mojo`;
    }
    handbook(): string { return "mojo"; }
}

function write(project: MojoProject, output: mut<Output>, folder: string, packages: Slice<PackageIdentity>, archives: Slice<string>): void {
    let writtenFault = false;
    for (let position: uint32 = 0; position < rowCount(project.files); position += 1) {
        const file = rowAt(project.files, position);
        if (file.path === "tsonic_runtime/fault.mojo") writtenFault = true;
        output.text(file.path, file.text);
    }
    const source = join(runtime(), "tsonic_runtime");
    for (const name of readdirSync(source)) {
        if (writtenFault && name === "fault.mojo") continue;
        if (name.endsWith(".mojo")) output.copy(`tsonic_runtime/${name}`, join(source, name));
    }
    output.text("manifest.json", manifestText(project.manifest, program(), pinned, packages));
    if (!project.manifest.start) return;
    output.next(buildLine(shown(folder), archives));
}

// Resolve the project module. Shared resolves and validates every name in request order.
function select(program: Program, entry: Entry, options: mut<MojoOptions>, output: mut<Output>): void {
    for (let position: uint32 = 0; position < program.modules(); position += 1) {
        const module = program.module(new Id<ModuleKey>(position));
        if (module.packageInstance !== "project" || module.name !== entry.module) continue;
        selectName(options, position, entry.name);
        return;
    }
    output.refuse("MOJO_EXPORT", `${entry.module} does not export a function ${entry.name} that code of Mojo can call.`);
}
