// The target `js`.
import type { NativeSlots } from "@index";
import type { InputBytes } from "@platform/input";
import { List, rowAt, rowCount } from "@platform/list";
import { Refusal } from "@program/targets/refusal";
import { codeProvider } from "../src/selection/diagnostic";
import type { Assembly, Program } from "@program/rows/program";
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
import { dirname, join } from "node:path";
import type { JavaScriptRequest } from "../src/selection/request";
import {
    createChoices,
    createOptions,
    emitJavaScript,
    javaScriptSlots,
    prepareJavaScript,
    selectEntry,
    selectName,
} from "../src/index";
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
    slots(): NativeSlots | null {
        return javaScriptSlots();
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

    emit(this: mut<JavaScript>, assembly: mut<Assembly>, plan: Plan, output: mut<Output>): void {
        let options = createOptions(this.worker);
        options.test = plan.test;
        let choices = createChoices();
        if (plan.entries.len() === 0 && assembly.program.main === null) {
            for (let i: uint32 = 0; i < assembly.program.entries(); i += 1) {
                selectEntry(choices, i);
            }
        }
        for (const entry of plan.entries) {
            const root = rootOf(assembly.program, entry.module);
            selectName(choices, root, entry.name);
        }
        const preparation = prepareJavaScript(assembly, choices);
        const issue = preparation.issue;
        if (issue !== null) {
            if (issue.site !== null) {
                let failure = new Refusal(codeProvider, issue.reason, issue.site);
                failure.related = issue.related;
                output.refusals.push(failure);
                return;
            }
            const at = issue.position;
            if (at !== null && at < plan.entries.len()) {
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
        if (output.refusals.len() > 0) {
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
            output.refusals.push(refused);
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
npm install @tsonic/common @tsonic/globals-js @tsonic/node-js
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
        output.text(mapPath(file.path), mapText(join(real, dirname(file.path)), sources, file.mappings));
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
