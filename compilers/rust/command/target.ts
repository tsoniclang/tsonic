// The target `rust`.
import { installed } from "@command/package/npm";
import { Id } from "@base/identity/id";
import type { InputBytes } from "@platform/input";
import { rowAt, rowCount } from "@platform/list";
import { ModuleKey } from "@source/project";
import type { Program } from "@program/rows/program";
import { Output } from "@command/output/output";
import { Answer } from "@command/project/answer";
import { Entry, Plan } from "@command/project/plan";
import { Question } from "@command/project/question";
import { Fields } from "@command/settings/fields";
import { Installed, Target } from "@command/target";
import { join, relative } from "node:path";
import { quoted } from "@command/output/json";
import { forward } from "@command/settings/paths";
import { createOptions } from "../src/index";
import type { RustFile } from "../src/project/files";
import { emitSelected, RustProject } from "../src/project/emission";
import type { FailurePlan } from "@program/targets/selection/failure";
import type { BrokerPlan } from "@program/targets/selection/wait";
import { reportOf } from "../src/selection/report";
import { RustOptions } from "../src/selection/options";
import { input } from "../reader/bytes";
import { version } from "../reader/tool";
import { environment } from "node:process";
import { execFileSync, ExecFileSyncOptions } from "node:child_process";
import { buildLine } from "./build";
import { handbook, projectIssue, setup } from "./project";
import { Reader } from "../reader/describe";
import { Bindings, reportEmission } from "./links";
import { describe } from "./describe";
import { manifestText } from "./manifest";
import { readExports } from "@command/settings/exports";

type Projection = (program: Program, failure: FailurePlan | null) => string;

function compilerHost(folder: string): string {
    const selected = environment().get("RUSTC") ?? "";
    const compiler = selected.isEmpty ? "rustc" : selected;
    let options = new ExecFileSyncOptions();
    options.cwd = folder;
    const args: string[] = ["-vV"];
    const report = execFileSync(compiler, args, options);
    if ((report.exitCode ?? -1) !== 0) {
        throw new Error("Cannot determine the Rust compiler host");
    }
    for (const line of report.stdout.split("\n")) {
        const host = line.start.after("host: ");
        if (host !== null) {
            return line.slice(host).trim();
        }
    }
    throw new Error("Rust compiler version report has no host");
}

function outputSystem(folder: string): string {
    const triple = environment().get("CARGO_BUILD_TARGET") ?? compilerHost(folder);
    if (triple === "aarch64-apple-darwin") {
        return "macos";
    }
    if (triple.startsWith("x86_64-") && triple.contains("-linux-")) {
        for (const ch of triple) {
            const code = ch.code;
            if ((code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122)) {
                continue;
            }
            if (code !== 45 && code !== 46 && code !== 95) {
                throw new Error("Expected a Rust target triple");
            }
        }
        return "linux";
    }
    throw new Error("Unsupported Rust output system " + triple);
}

export class Rust implements Target {
    private reader: Reader;
    private projection: Projection | null;

    constructor(projection: owned<Projection | null>) {
        this.projection = move(projection);
        this.reader = new Reader();
    }

    name(): string {
        return "rust";
    }
    handbook(): string {
        return "rust";
    }
    setup(): string {
        return setup();
    }
    program(): string {
        return "tsonic-rust " + version();
    }
    sourceEnding(): string {
        return ".rs";
    }
    input(content: owned<uint8[]>): InputBytes {
        return input(move(content));
    }
    configure(this: mut<Rust>, own: mut<Fields>, plan: mut<Plan>): void {
        readExports(own, plan);
        plan.system(outputSystem(plan.folder));
        plan.requestExecutor("@tsonic/rust");
        plan.provider("@tsonic/rust", "common:pointers");
    }

    installed(folder: string, application: boolean): Installed[] {
        return installed(folder, application);
    }

    describe(this: mut<Rust>, question: Question, answer: mut<Answer>): void {
        describe(this.reader, question, answer);
    }

    emit(this: mut<Rust>, program: Program, plan: Plan, output: mut<Output>): void {
        let options = createOptions();
        options.test = plan.test;
        options.executor = plan.executor;
        const broker: borrow<BrokerPlan | null> = plan.broker;
        if (broker !== null) {
            options.idle = broker.idle;
        }
        const failure: borrow<FailurePlan | null> = plan.failure;
        if (failure !== null) {
            const report = reportOf(program, failure);
            if (report === null) {
                return output.refuse("RUST_LINK", "Invalid planned failure detail");
            }
            options.report = report;
        }
        for (const entry of plan.entries) {
            select(program, entry, options);
        }
        this.reader.files.add(join(plan.folder, "Cargo.toml"));
        this.reader.files.add(join(plan.folder, "node_modules/@tsonic/rust/runtime/Cargo.toml"));
        let bindings = new Bindings();
        let selected = bindings.prepare(this.reader, program, options, output);
        if (selected === null || output.failure !== null || output.refusals.count > 0) {
            return;
        }
        for (const file of this.reader.files) {
            output.uses(file);
        }
        const emission = emitSelected(program, options, selected);
        const refused = emission.diagnostic;
        if (refused !== null) {
            return reportEmission(output, refused);
        }
        const project: borrow<RustProject | null> = emission.project;
        if (project !== null) {
            const reason = projectIssue(plan.folder, plan.output, project.manifest.start);
            if (reason !== null) {
                return output.refuse("RUST_LINK", reason + "\n" + handbook);
            }
            const projectGraph: borrow<Projection | null> = this.projection;
            if (projectGraph !== null) {
                output.text("host-graph.json", projectGraph(program, failure));
            }
            write(
                project,
                output,
                manifestText(project.manifest, this.program(), this.reader.crates),
                modules(plan, this.reader.sources),
            );
        }
    }
}

function modules(plan: Plan, sources: string[]): string {
    let lines: string[] = [];
    for (let i: uint32 = 0; i < sources.count; i += 2) {
        const path = forward(relative(plan.output, sources[i + 1]));
        lines.add("#[path = " + quoted(path) + "] mod " + sources[i] + ";");
    }
    return lines.join("\n");
}

function write(project: RustProject, output: mut<Output>, manifest: string, native: string): void {
    for (let position: uint32 = 0; position < rowCount(project.files); position += 1) {
        const file: borrow<RustFile> = rowAt(project.files, position);
        const root = project.manifest.start ? "main.rs" : "lib.rs";
        if (file.path === root && !native.isEmpty) {
            output.text(file.path, file.text + "\n" + native + "\n");
        } else {
            output.text(file.path, file.text);
        }
    }
    output.text("manifest.json", manifest);
    output.next(buildLine());
}

// Resolve the project path only. Shared owns the meaning of the export request.
function select(program: Program, entry: Entry, options: mut<RustOptions>): void {
    let position: uint32 = 0;
    while (position < program.modules()) {
        const module = program.module(new Id<ModuleKey>(position));
        if (module.packageInstance === "project" && module.name === entry.module) {
            break;
        }
        position += 1;
    }
    options.named(position, entry.name);
}
