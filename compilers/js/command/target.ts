// The target `js`.
import type { InputBytes } from "@platform/input";
import { List, rowAt, rowCount } from "@platform/list";
import type { FailurePlan } from "@program/targets/selection/failure";
import type { Program } from "@program/rows/program";
import { Id } from "@base/identity/id";
import type { ModuleKey } from "@source/project";
import { commandLine, pathArgument } from "@command/output/line";
import { Output } from "@command/output/output";
import { realFolder, shown } from "@command/package/sources";
import { Answer } from "@command/project/answer";
import { type Entry, Plan } from "@command/project/plan";
import { Question } from "@command/project/question";
import { Fields } from "@command/settings/fields";
import { installed } from "@command/package/npm";
import { Installed, Target } from "@command/target";
import { join } from "node:path";
import type { JavaScriptRequest } from "../src/selection/request";
import { createChoices, createOptions, emitJavaScript, prepareJavaScript, selectEntry, selectName } from "../src/index";
import { JavaScriptFile, JavaScriptProject } from "../src/project/emission";
import type { InternalError } from "../src/selection/diagnostic";
import { describe } from "./describe";
import { link } from "./links";
import { manifestText } from "./manifest";
import { mapComment, mapPath, mapText } from "./maps";
import { Reader, input, program, runtime } from "./reader";
import { configure } from "./settings";

export class JavaScript implements Target {
    private reader: Reader;
    private worker: boolean;

    constructor() {
        this.reader = new Reader();
        this.worker = false;
    }

    name(): string {
        return "js";
    }
    program(): string {
        return program();
    }
    sourceEnding(): string {
        return ".js";
    }
    input(content: owned<uint8[]>): InputBytes {
        return input(move(content));
    }
    configure(this: mut<JavaScript>, own: mut<Fields>, plan: mut<Plan>): void {
        this.worker = configure(own, plan);
    }

    installed(folder: string, application: boolean): Installed[] {
        return installed(folder, application);
    }

    describe(this: mut<JavaScript>, question: Question, answer: mut<Answer>): void {
        describe(this.reader, question, answer);
    }

    emit(this: mut<JavaScript>, program: Program, plan: Plan, output: mut<Output>): void {
        let options = createOptions(this.worker);
        options.test = plan.test;
        let choices = createChoices();
        const failure: borrow<FailurePlan | null> = plan.failure;
        if (failure !== null) {
            choices.report.plan(failure);
        }
        if (plan.entries.count === 0 && program.main === null) {
            for (let i: uint32 = 0; i < program.entries(); i += 1) {
                selectEntry(choices, i);
            }
        }
        for (const entry of plan.entries) {
            const root = rootOf(program, entry.module);
            selectName(choices, root, entry.name);
        }
        const preparation = prepareJavaScript(program, choices);
        const issue = preparation.issue;
        if (issue !== null) {
            const at = issue.position;
            if (at !== null && at < plan.entries.count) {
                const entry: borrow<Entry> = plan.entries[at];
                output.refuse("JS_EXPORT", `${issue.reason} concrete function export ${entry.name} in ${entry.module}`);
            } else {
                output.refuse("JS_EXPORT", issue.reason);
            }
            return;
        }
        const request: borrow<JavaScriptRequest | null> = preparation.request;
        if (request === null) {
            throw new Error("Missing prepared selection");
        }
        link(request, plan, options, this.reader, output);
        if (output.refusals.count > 0) {
            return;
        }
        const emission = emitJavaScript(request, options);
        const internal: borrow<InternalError | null> = emission.internal;
        if (internal !== null) {
            output.fail(`${internal.diagnostic.message}: ${internal.cause.message}`);
            return;
        }
        const refused = emission.diagnostic;
        if (refused !== null) {
            const site = refused.site;
            if (site === null) {
                output.refuse(refused.code, refused.message);
            } else {
                output.refuseAt(site.instance, site.source, site.start, refused.code, refused.message);
                const related = refused.related;
                if (related !== null && related.instance === site.instance && related.source === site.source) {
                    output.relate(related.start);
                }
            }
            return;
        }
        const project: borrow<JavaScriptProject | null> = emission.project;
        if (project !== null) {
            write(project, output, plan.output);
        }
    }

    setup(): string {
        return `npm init -y
npm install --save-dev tsonic @tsonic/javascript
npm install @tsonic/globals-js @tsonic/node-js
npx tsonic new js`;
    }
    handbook(): string {
        return "javascript";
    }
}

function write(project: JavaScriptProject, output: mut<Output>, folder: string): void {
    const real = realFolder(folder);
    for (let i: uint32 = 0; i < rowCount(project.declarations); i += 1) {
        const file: borrow<JavaScriptFile> = rowAt(project.declarations, i);
        output.text(file.path, file.text);
    }
    for (let position: uint32 = 0; position < rowCount(project.files); position += 1) {
        const file: borrow<JavaScriptFile> = rowAt(project.files, position);
        const sources: borrow<List<string> | null> = file.sources;
        if (sources === null) {
            output.text(file.path, file.text);
            continue;
        }
        output.text(file.path, file.text + mapComment(file.path));
        output.text(mapPath(file.path), mapText(real, sources, file.mappings));
    }
    for (let position: uint32 = 0; position < rowCount(project.runtime); position += 1) {
        const name = rowAt(project.runtime, position);
        output.copy(`runtime/${name}`, join(runtime(), name));
    }
    output.text("manifest.json", manifestText(project, program()));
    const launcher = project.launcher;
    if (launcher !== null) {
        output.next(commandLine(["node", pathArgument(shown(folder) + "/" + launcher)]));
    }
}

// The position in the program of a module of the package itself.
function rootOf(program: Program, module: string): uint32 {
    for (let position: uint32 = 0; position < program.modules(); position += 1) {
        const row = program.module(new Id<ModuleKey>(position));
        if (row.packageInstance === "project" && row.name === module) {
            return position;
        }
    }
    throw new Error(`The program has no module ${module}`);
}
