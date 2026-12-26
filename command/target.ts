import { manifestText } from "./manifest";
import type { InputBytes } from "@platform/input";
import type { Program } from "@program/rows/program";
import { unsupported } from "@program/targets/refusal";
import { Output } from "@command/output/output";
import { shown } from "@command/package/sources";
import { Answer } from "@command/project/answer";
import { Plan } from "@command/project/plan";
import { Question } from "@command/project/question";
import { Fields } from "@command/settings/fields";
import { Installed, NewFile, Target } from "@command/target";
import { createOptions, emitCSharp } from "../src/index";
import { CSharpProject } from "../src/project/emission";
import { program as identity, runtime } from "../libraries/tool";
import { join } from "node:path";
import { input } from "../libraries/bytes";
import { buildLine } from "./build";
import { created } from "./create";
import { describe } from "./describe";
import { configure } from "./settings";

export class CSharp implements Target {
    private project: string | null;
    constructor() { this.project = null; }

    name(): string { return "csharp"; }
    program(): string { return identity(); }
    ending(): string { return ".cs"; }
    input(content: owned<uint8[]>): InputBytes { return input(move(content)); }
    configure(this: mut<CSharp>, own: mut<Fields>, plan: mut<Plan>): void { this.project = configure(own, plan); }
    installed(folder: string, application: boolean): Installed[] { return []; }
    describe(this: mut<CSharp>, question: Question, answer: mut<Answer>): void { describe(question, answer); }

    emit(this: mut<CSharp>, program: Program, plan: Plan, output: mut<Output>): void {
        if (this.project !== null || plan.entries.count !== 0) {
            const reason = unsupported("CSHARP", "native projects and library exports", null);
            output.refuse(reason.code, reason.message);
            return;
        }
        const options = createOptions();
        const emission = emitCSharp(program, options);
        const refused = emission.diagnostic;
        if (refused !== null) {
            const site = refused.site;
            if (site === null) output.refuse(refused.code, refused.message);
            else output.refuseAt(site.instance, site.source, site.start, refused.code, refused.message);
        }
        const project: borrow<CSharpProject | null> = emission.project;
        if (project !== null) write(project, output, plan.output);
    }

    created(folder: string, library: boolean, output: string): NewFile[] { return created(); }
}

function write(project: CSharpProject, output: mut<Output>, folder: string): void {
    for (const file of project.files) output.text(file.path, file.text);
    for (const name of project.runtime) output.copy("runtime/" + name, join(runtime(), name));
    output.text("manifest.json", manifestText(project, identity()));
    output.next(buildLine(shown(folder)));
}
