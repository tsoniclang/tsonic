// The target `rust`.
import { installed } from "@command/package/npm";
import { Id } from "@base/identity/id";
import type { InputBytes } from "@platform/input";
import { rowAt, rowCount } from "@platform/list";
import type { Entry as ProgramEntry } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import { Output } from "@command/output/output";
import { Answer } from "@command/project/answer";
import { Entry, Plan } from "@command/project/plan";
import { Question } from "@command/project/question";
import { Fields } from "@command/settings/fields";
import { Installed, Target } from "@command/target";
import { join } from "node:path";
import { createOptions, emitRust, selectEntry } from "../src/index";
import type { RustFile } from "../src/project/files";
import { RustProject } from "../src/project/emission";
import { RustOptions } from "../src/selection/options";
import { input } from "../libraries/bytes";
import { version } from "../libraries/tool";
import { buildLine } from "./build";
import { handbook, projectIssue, setup } from "./project";
import { Reader } from "../libraries/describe";
import { links } from "./links";
import { describe } from "./describe";
import { manifestText } from "./manifest";
import { readExports } from "@command/settings/exports";

export class Rust implements Target {
    private reader: Reader;
    private files: Set<string>;

    constructor() {
        this.reader = new Reader();
        this.files = new Set<string>();
    }

    name(): string { return "rust"; }
    handbook(): string { return "rust"; }
    setup(): string { return setup(); }
    program(): string { return "tsonic-rust " + version(); }
    ending(): string { return ".rs"; }
    input(content: owned<uint8[]>): InputBytes { return input(move(content)); }
    configure(this: mut<Rust>, own: mut<Fields>, plan: mut<Plan>): void { readExports(own, plan); }

    installed(folder: string, application: boolean): Installed[] { return installed(folder, application); }

    describe(this: mut<Rust>, question: Question, answer: mut<Answer>): void { describe(this.reader, question, answer, this.files); }

    emit(this: mut<Rust>, program: Program, plan: Plan, output: mut<Output>): void {
        let options = createOptions();
        options.test = plan.test;
        for (const entry of plan.entries) select(program, entry, options, output);
        output.uses(join(plan.folder, "Cargo.toml"));
        output.uses(join(plan.folder, "node_modules/@tsonic/rust/runtime/Cargo.toml"));
        if (output.refusals.count > 0) return;
        for (const file of this.files) output.uses(file);
        const native = links(this.reader, program, options, plan, output);
        if (output.refusals.count > 0) return;
        const emission = emitRust(program, options);
        const refused = emission.diagnostic;
        if (refused !== null) {
            const site = refused.site;
            if (site === null) output.refuse(refused.code, refused.message);
            else output.refuseAt(site.instance, site.source, site.start, refused.code, refused.message);
        }
        const project: borrow<RustProject | null> = emission.project;
        if (project !== null) {
            const reason = projectIssue(plan.folder, plan.output, project.manifest.start);
            if (reason !== null) return output.refuse("RUST_LINK", reason + "\n" + handbook);
            write(project, output, manifestText(project.manifest, this.program(), this.reader.crates), native);
        }
    }

}

function write(project: RustProject, output: mut<Output>, manifest: string, native: string): void {
    for (let position: uint32 = 0; position < rowCount(project.files); position += 1) {
        const file: borrow<RustFile> = rowAt(project.files, position);
        const root = project.manifest.start ? "main.rs" : "lib.rs";
        if (file.path === root && !native.isEmpty) output.text(file.path, file.text + "\n" + native + "\n");
        else output.text(file.path, file.text);
    }
    output.text("manifest.json", manifest);
    output.next(buildLine());
}

// The function of the package itself that a caller of the output can use.
function select(program: Program, entry: Entry, options: mut<RustOptions>, output: mut<Output>): void {
    for (let position: uint32 = 0; position < program.rows.entries.count(); position += 1) {
        const row = program.rows.entries.at(new Id<ProgramEntry>(position));
        const module = program.rows.modules.at(row.root);
        if (module.packageInstance !== "project" || module.name !== entry.module || row.name !== entry.name) continue;
        selectEntry(options, position);
        return;
    }
    output.refuse("RUST_EXPORT", `${entry.module} does not export a function ${entry.name} that code of Rust can call.`);
}
