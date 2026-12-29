// The target `rust`.
import { installed } from "@command/package/npm";
import { Id } from "@base/identity/id";
import type { NativeSlots } from "@index";
import type { InputBytes } from "@platform/input";
import { rowAt, rowCount } from "@platform/list";
import { ModuleKey } from "@source/project";
import type { Assembly, Program } from "@program/rows/program";
import { Output } from "@command/output/output";
import { Answer } from "@command/project/answer";
import { Entry, Plan } from "@command/project/plan";
import { Question } from "@command/project/question";
import { Fields } from "@command/settings/fields";
import { Installed, Target } from "@command/target";
import { join as joinPath, relative } from "node:path";
import { quoted } from "@command/output/json";
import { forward } from "@command/settings/paths";
import { createOptions } from "../src/index";
import type { RustFile } from "../src/project/files";
import { emitSelected, RustProject } from "../src/project/emission";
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

type Projection = (program: Program) => string;

function compilerHost(folder: string): string {
    const selected = environment().get("RUSTC") ?? "";
    const compiler = selected.isEmpty() ? "rustc" : selected;
    let options = new ExecFileSyncOptions();
    options.cwd = folder;
    const args: string[] = ["-vV"];
    const report = execFileSync(compiler, args, options);
    if ((report.exitCode ?? -1) !== 0) {
        throw new Error("Cannot determine the Rust compiler host");
    }
    for (const line of report.stdout.split("\n")) {
        const host = line.start().after("host: ");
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
    private setupProblem: string | null;
    private projection: Projection | null;

    constructor(projection: owned<Projection | null>) {
        this.projection = move(projection);
        this.reader = new Reader();
        this.setupProblem = null;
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
    slots(): NativeSlots | null {
        return null;
    }
    input(content: owned<uint8[]>): InputBytes {
        return input(move(content));
    }
    configure(this: mut<Rust>, own: mut<Fields>, plan: mut<Plan>): void {
        readExports(own, plan);
        this.setupProblem = this.reader.tools.missing(plan.folder, false);
        if (this.setupProblem !== null) {
            // Without a compiler host there is no system for filtering modules.
            // Report this once through the command's global diagnostic in describe.
            return;
        }
        plan.system(outputSystem(plan.folder));
        const wrapper = "@tsonic/rust";
        plan.driver(wrapper, "launch", "common:executor/driver", "launch");
        plan.driver(wrapper, "executor", "common:executor/driver", "Executor");
        plan.driver(wrapper, "install", "common:tasks/install", "install");
        plan.driver(wrapper, "frame", "common:tasks/frame", "frame");
        plan.driver(wrapper, "report", "common:executor/loop", "reportUncaught");
        plan.driver(wrapper, "host", "common:host-failure", "raise");
        plan.driver(wrapper, "claim", "common:host-failure", "claim");
        plan.sourceType(wrapper, "address", "common:pointers", "Pointer");
    }

    installed(folder: string, application: boolean): Installed[] {
        return installed(folder, application);
    }

    describe(this: mut<Rust>, question: Question, answer: mut<Answer>): void {
        const reason = this.setupProblem;
        if (reason !== null) {
            return answer.refuse("RUST_VERSION", reason + "\n" + handbook);
        }
        describe(this.reader, question, answer);
    }

    emit(this: mut<Rust>, assembly: mut<Assembly>, plan: Plan, output: mut<Output>): void {
        let options = createOptions();
        options.test = plan.test;
        for (const entry of plan.entries) {
            select(assembly.program, entry, options);
        }
        this.reader.files.insert(joinPath(plan.folder, "Cargo.toml"));
        this.reader.files.insert(joinPath(plan.folder, "node_modules/@tsonic/rust/runtime/Cargo.toml"));
        let bindings = new Bindings();
        let selected = bindings.prepare(this.reader, assembly.program, options, output);
        if (selected === null || output.failure !== null || output.refusals.len() > 0) {
            return;
        }
        for (const file of this.reader.files) {
            output.uses(file);
        }
        const emission = emitSelected(assembly.program, options, selected);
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
                output.text("host-graph.json", projectGraph(assembly.program));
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
    for (let i: uint32 = 0; i < sources.len(); i += 2) {
        const path = forward(relative(plan.output, sources[i + 1]));
        lines.push("#[path = " + quoted(path) + "] mod " + sources[i] + ";");
    }
    return lines.join("\n");
}

function write(project: RustProject, output: mut<Output>, manifest: string, native: string): void {
    for (let position: uint32 = 0; position < rowCount(project.files); position += 1) {
        const file: borrow<RustFile> = rowAt(project.files, position);
        const root = project.manifest.start ? "main.rs" : "lib.rs";
        if (file.path === root && !native.isEmpty()) {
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
