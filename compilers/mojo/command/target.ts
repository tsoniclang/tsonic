// The target `mojo`.
import { Id } from "@base/identity/id";
import type { ModuleKey } from "@source/project";
import type { NativeSlots } from "@index";
import type { InputBytes } from "@platform/input";
import { rowAt, rowCount } from "@platform/list";
import type { Assembly, Program } from "@program/rows/program";
import { Output } from "@command/output/output";
import { shown } from "@command/package/sources";
import { Answer } from "@command/project/answer";
import { Entry, Plan } from "@command/project/plan";
import { Question } from "@command/project/question";
import { Fields } from "@command/settings/fields";
import { installed } from "@command/package/npm";
import { Installed, Target } from "@command/target";
import { arch, platform } from "node:process";
import { readdirSync } from "node:fs";
import { join as joinPath } from "node:path";
import { createOptions, selectName } from "../src/index";
import { SelectionIssue } from "@program/targets/publication/select";
import { emitSelected, MojoProject } from "../src/project/emission";
import { OutputOrder, selectExports, exportIssue } from "../src/selection/exports";
import { MojoOptions } from "../src/project/options";
import { PackageIdentity, Reader } from "../reader/describe";
import { input } from "../reader/bytes";
import { pinned } from "../reader/standard";
import { program, runtime } from "../reader/tool";
import { buildLine } from "./build";
import { describe } from "./describe";
import { link, supplied } from "./links";
import { manifestText } from "./manifest";
import { readExports } from "@command/settings/exports";

export class Mojo implements Target {
    private reader: Reader;

    constructor() {
        this.reader = new Reader();
    }

    name(): string {
        return "mojo";
    }
    program(): string {
        return program();
    }
    sourceEnding(): string {
        return ".mojo";
    }
    slots(): NativeSlots | null {
        return null;
    }
    input(content: owned<uint8[]>): InputBytes {
        return input(move(content));
    }
    configure(this: mut<Mojo>, own: mut<Fields>, plan: mut<Plan>): void {
        const system = platform();
        const cpu = arch();
        if (system === "linux" && cpu === "x64") {
            plan.system("linux");
        } else if (system === "darwin" && cpu === "arm64") {
            plan.system("macos");
        }
        const wrapper = "@tsonic/mojo";
        plan.driver(wrapper, "launch", "common:executor/driver", "launch");
        plan.driver(wrapper, "worker", "common:executor/driver", "worker");
        plan.driver(wrapper, "install", "common:tasks/install", "install");
        plan.driver(wrapper, "frame", "common:tasks/frame", "frame");
        plan.driver(wrapper, "report", "common:executor/loop", "reportUncaught");
        plan.driver(wrapper, "host", "common:host-failure", "raise");
        plan.driver(wrapper, "claim", "common:host-failure", "claim");
        plan.driver(wrapper, "executor", "common:executor/driver", "Executor");
        plan.sourceType(wrapper, "pointer", "common:pointers", "Pointer");
        readExports(own, plan);
    }

    installed(folder: string, application: boolean): Installed[] {
        return installed(folder, application);
    }

    describe(this: mut<Mojo>, question: Question, answer: mut<Answer>): void {
        describe(this.reader, question, answer);
    }

    emit(this: mut<Mojo>, assembly: mut<Assembly>, plan: Plan, output: mut<Output>): void {
        for (const path of this.reader.inputs) {
            output.uses(path);
        }
        for (const root of this.reader.roots) {
            output.link(root.value.name.split(".").join("/"), root.key);
        }
        let options = createOptions();
        options.test = plan.test;
        options.styleNames = plan.styleNames;
        for (const entry of plan.entries) {
            select(assembly.program, entry, options, output);
        }
        if (output.refusals.len() > 0) {
            return;
        }
        const selection = selectExports(assembly, options.entries);
        if (is<SelectionIssue>(selection)) {
            const issue = exportIssue(assembly.program, options.entries, selection);
            return output.refuse(issue.code, issue.message);
        }
        const order = new OutputOrder(assembly.program, selection, options.styleNames);
        supplied(assembly.program, order, options, this.reader, output);
        if (output.refusals.len() > 0) {
            return;
        }
        const archives = link(assembly.program, order, plan, options, output);
        if (output.refusals.len() > 0) {
            return;
        }
        const emission = emitSelected(assembly.program, order, options);
        const refused = emission.diagnostic;
        if (refused !== null) {
            const site = refused.site;
            if (site === null) {
                output.refuse(refused.code, refused.message);
            } else {
                output.refuseAt(site.instance, site.source, site.start, refused.code, refused.message);
            }
        }
        const project: borrow<MojoProject | null> = emission.project;
        if (project !== null) {
            write(project, output, plan.output, this.reader.packages, archives);
        }
    }

    setup(): string {
        return `pixi init -c https://conda.modular.com/max/ -c conda-forge
pixi add "mojo==${pinned}"
pixi run mojo --version
npm init -y
npm install --save-dev tsonic @tsonic/mojo
npm install @tsonic/common @tsonic/globals-native @tsonic/node-native
npx tsonic new mojo`;
    }
    handbook(): string {
        return "mojo";
    }
}

function write(
    project: MojoProject,
    output: mut<Output>,
    folder: string,
    packages: Slice<PackageIdentity>,
    archives: Slice<string>,
): void {
    for (let position: uint32 = 0; position < rowCount(project.files); position += 1) {
        const file = rowAt(project.files, position);
        output.text(file.path, file.text);
    }
    const source = joinPath(runtime(), "tsonic_runtime");
    for (const name of readdirSync(source)) {
        if (name.endsWith(".mojo")) {
            output.copy(`tsonic_runtime/${name}`, joinPath(source, name));
        }
    }
    output.text("manifest.json", manifestText(project.manifest, program(), pinned, packages));
    if (!project.manifest.start) {
        return;
    }
    output.next(buildLine(shown(folder), archives));
}

// Resolve the project module. Shared resolves and validates every name in request order.
function select(program: Program, entry: Entry, options: mut<MojoOptions>, output: mut<Output>): void {
    for (let position: uint32 = 0; position < program.modules(); position += 1) {
        const module = program.module(new Id<ModuleKey>(position));
        if (module.packageInstance !== "project" || module.name !== entry.module) {
            continue;
        }
        selectName(options, position, entry.name);
        return;
    }
    output.refuse(
        "MOJO_EXPORT",
        `${entry.module} does not export a function ${entry.name} that code of Mojo can call.`,
    );
}
