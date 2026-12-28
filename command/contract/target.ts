// An invented target for the cases. It knows no platform: it takes the bytes of the frontend from the backend that runs it.
import type { InputBytes } from "@platform/input";
import { createList, rowAt, rowCount } from "@platform/list";
import type { ExecutorPlan, FailurePlan, ModuleRow } from "@public/program";
import { type Choice, selectWithProviders, Selection } from "@program/targets/selection/selection";
import { Callers } from "@program/targets/callers";
import { Providers } from "@program/targets/selection/providers";
import type { Program } from "@program/rows/program";
import { programModules } from "@index";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Output } from "../output/output";
import { Answer, OmittedInput, OmittedType } from "../project/answer";
import { Plan } from "../project/plan";
import { Question } from "../project/question";
import { readExports } from "../settings/exports";
import { Fields } from "../settings/fields";
import { Installed, Target } from "../target";

const library = "lib@1";

export class Invented<Backend extends Target> implements Target {
    private readonly backend: Backend;
    private flag: boolean;
    private suffix: string;
    private unavailable: boolean;
    // Whether the output links to the native files of each package that has the module `native.ts`.
    private links: boolean;
    // The path of one more file, right or wrong.
    private more: string | null;
    // The path of a file that the target says it has read.
    private reads: string | null;
    private requests: string[];
    // How often the target was asked for descriptions.
    private asked: uint32;

    constructor(backend: owned<Backend>) {
        this.backend = move(backend);
        this.flag = false;
        this.suffix = ".native";
        this.unavailable = false;
        this.links = false;
        this.more = null;
        this.reads = null;
        this.requests = [];
        this.asked = 0;
    }

    name(): string { return "x"; }
    program(): string { return "tsonic-x 1.0.0"; }
    sourceEnding(): string { return this.suffix; }
    ending(): string { return ".native"; }
    input(content: owned<uint8[]>): InputBytes { return this.backend.input(move(content)); }

    configure(this: mut<Invented<Backend>>, own: mut<Fields>, plan: mut<Plan>): void {
        const suffix = own.text("suffix");
        if (suffix !== null) this.suffix = suffix.text;
        const unavailable = own.truth("unavailable");
        this.unavailable = unavailable !== null && unavailable.value;
        const flag = own.truth("flag");
        this.flag = flag !== null && flag.value;
        const links = own.truth("links");
        this.links = links !== null && links.value;
        const more = own.text("more");
        if (more !== null) this.more = more.text;
        const reads = own.text("reads");
        if (reads !== null) this.reads = reads.text;
        for (const request of own.texts("archives")) this.requests.add(request.text);
        const system = own.text("system");
        if (system !== null) plan.system(system.text);
        const runtime = own.text("runtime");
        if (runtime !== null) plan.runtime(runtime.text);
        const executor = own.text("executor");
        if (executor !== null) plan.requestExecutor(executor.text);
        const events = own.text("events");
        if (events !== null) plan.requestOffer(events.text);
        const broker = own.text("broker");
        if (broker !== null) plan.requestBroker(broker.text);
        readExports(own, plan);
        const entry = own.text("entry");
        if (entry !== null) plan.entry(entry, "go");
    }

    // Each line of the file `installed` has the instance and the folder of a package.
    installed(folder: string, application: boolean): Installed[] {
        let rows: Installed[] = [];
        const path = join(folder, "installed");
        if (!existsSync(path)) return this.backend.installed(folder, application);
        for (const line of readFileSync(path, "utf8").split("\n")) {
            const words = line.split(" ");
            if (words.count === 2) rows.add(new Installed(words[0], join(folder, words[1])));
        }
        return move(rows);
    }

    // The library `lib:math` has `twice`, `choose`, which is left out for a text, and `never`, which cannot be used.
    describe(this: mut<Invented<Backend>>, question: Question, answer: mut<Answer>): void {
        this.asked += 1;
        if (this.unavailable) {
            const reason = question.library ? "The platform x cannot describe this source library."
                : "The platform x cannot describe this package.";
            return answer.refuse("X03", reason);
        }
        let known = false;
        let row: uint32 = 0;
        for (const use of question.uses) {
            const path = use.source;
            if (path !== null) {
                const name = readFileSync(path, "utf8").trim();
                const instance = `file@${use.instance}`;
                const id = `${instance}/${use.specifier}`;
                answer.module(instance, use.specifier, path, name);
                answer.item(id, name, name, `export declare function ${name}(): int32;`);
                operation(answer, id);
                answer.found(row, instance, use.specifier);
            } else if (use.specifier === "lib:math") {
                if (!known) math(answer);
                known = true;
                answer.found(row, library, "math");
            } else answer.missing(row, `The platform x has no ${use.specifier}.`);
            row += 1;
        }
    }

    emit(this: mut<Invented<Backend>>, program: Program, plan: Plan, output: mut<Output>): void {
        const events = plan.events;
        if (events !== null) {
            const selected = selectWithProviders(program, createList<Choice>(), new Providers());
            if (is<Selection>(selected)) {
                const reached = selected.index.body(selected.bodies.instance(events.offer))
                    || selected.index.body(selected.bodies.instance(events.eventOwner));
                output.text("events.txt", reached ? "reached" : "selected");
                for (const row of plan.providers) {
                    if (row.needsOffer) output.text("package.txt", plan.packageFolder(row.instance));
                }
            }
        }
        if (plan.broker !== null) {
            let providers = new Providers();
            const driver: borrow<ExecutorPlan | null> = plan.executor;
            if (driver !== null) providers.executor(driver);
            const chosen = selectWithProviders(program, createList<Choice>(), providers);
            if (is<Selection>(chosen)) {
                const reached = chosen.index.body(chosen.bodies.instance(plan.broker.readyWhile));
                output.text("broker.txt", reached ? "reached" : "selected");
                if (driver !== null) {
                    const all = chosen.index.body(chosen.bodies.instance(driver.enter)) && chosen.index.body(chosen.bodies.instance(driver.stop))
                        && chosen.index.body(chosen.bodies.instance(driver.port)) && chosen.index.body(chosen.bodies.instance(driver.post))
                        && chosen.index.body(chosen.bodies.instance(driver.run));
                    const incoming = chosen.outside.gives(driver.resumeType) && chosen.outside.gives(driver.endType)
                        && chosen.outside.crosses(driver.portType);
                    let extra = "";
                    if (chosen.index.body(chosen.bodies.instance(driver.current))) extra += "C";
                    if (chosen.index.body(chosen.bodies.instance(driver.subscribe))) extra += "S";
                    if (chosen.index.body(chosen.bodies.instance(driver.cancel))) extra += "X";
                    if (chosen.index.body(chosen.bodies.instance(driver.microtask))) extra += "M";
                    if (chosen.index.body(chosen.bodies.instance(driver.uncaught))) extra += "U";
                    if (chosen.index.body(chosen.bodies.instance(driver.worker))) extra += "W";
                    if (chosen.outside.gives(driver.deliverType)) extra += "D";
                    output.text("operations.txt", extra);
                    const starts = new Callers(program, chosen).startsTask();
                    const calls = starts.value(driver.resumeType) && starts.value(driver.endType);
                    const fails = chosen.failures.value(driver.resumeType) && chosen.failures.value(driver.endType);
                    if (all && incoming && calls && fails && rowCount(chosen.entries) === 1) output.text("loop.txt", "private");
                    if (!chosen.index.body(chosen.bodies.instance(driver.run)) && !chosen.index.body(chosen.bodies.instance(driver.enter))
                        && !chosen.index.body(chosen.bodies.instance(driver.stop)) && !chosen.index.body(chosen.bodies.instance(driver.port))
                        && !chosen.index.body(chosen.bodies.instance(driver.post)) && !chosen.outside.gives(driver.resumeType)
                        && !chosen.outside.gives(driver.endType) && !chosen.outside.crosses(driver.portType)) output.text("loop.txt", "unused");
                }
            }
        }
        const failure: borrow<FailurePlan | null> = plan.failure;
        if (failure !== null) {
            let kinds: string[] = [];
            for (let i: uint32 = 0; i < failure.count(); i += 1) kinds.add(failure.name(i));
            output.text("kinds.txt", kinds.join(","));
        }
        for (const request of this.requests) {
            const parts = request.split(" ");
            const file = output.archive(parts[0], parts[1], parts[2], parts[3]);
            if (file === null) return;
        }
        const rows = programModules(program);
        let lines: string[] = [];
        for (let position: uint32 = 0; position < rowCount(rows); position += 1) {
            const row: borrow<ModuleRow> = rowAt(rows, position);
            lines.add(`${row.instance} ${row.module} ${row.path}`);
            if (row.module === "broken.ts") {
                output.text("partial.txt", "partial");
                output.fail("The test emitter failed.");
                return;
            }
            if (row.module === "refused.ts") output.refuseAt(row.instance, row.module, 7, "X01", "The platform x cannot build this.");
            if (row.module === "native.ts") {
                const native = plan.native(row.instance, row.module) ?? "";
                if (this.links) output.link(`native/${row.instance}`, row.instance);
                if (!existsSync(native)) output.refuseAt(row.instance, row.module, 0, "X02", "The native file is missing.");
            }
        }
        for (const entry of plan.entries) lines.add(`entry ${entry.module} ${entry.name}`);
        lines.add(`flag ${this.flag}`);
        lines.add(`asked ${this.asked}`);
        output.text("modules.txt", `${lines.join("\n")}\n`);
        let bytes: uint8[] = [];
        bytes.add(65);
        bytes.add(10);
        output.bytes("deep/bytes.bin", move(bytes));
        output.copy("copied.txt", join(plan.folder, "tsonic.json"));
        const more = this.more;
        if (more !== null) output.text(more, "more\n");
        const reads = this.reads;
        if (reads !== null) output.uses(join(plan.folder, reads));
        output.next("Start it with x.");
    }

    setup(): string { return "example init"; }
    handbook(): string { return "example"; }
}

function operation(answer: mut<Answer>, id: string): void {
    answer.requires(id, "whole", 0, "nothing", null);
    answer.thread(id, "any", 0);
}

function inputOf(text: string | null, kind: string): OmittedInput {
    let kinds: string[] = [];
    kinds.add(kind);
    let types: OmittedType[] = [];
    types.add(new OmittedType(text, [], move(kinds)));
    return new OmittedInput(move(types));
}

function eitherOf(texts: string[], kinds: string[]): OmittedInput {
    let types: OmittedType[] = [];
    let position: uint32 = 0;
    for (const text of texts) {
        types.add(new OmittedType(text, [], [kinds[position]]));
        position += 1;
    }
    return new OmittedInput(move(types));
}

function math(answer: mut<Answer>): void {
    answer.module(library, "math", "lib:math", "1");
    answer.item("twice", "twice", "twice", "export declare function twice(value: float64): float64;");
    operation(answer, "twice");
    answer.item("choose", "choose", "choose", "export declare function choose(value: float64): float64;");
    operation(answer, "choose");
    let inputs: OmittedInput[] = [];
    inputs.add(inputOf("string", "text"));
    answer.omitCall("choose.text", null, "choose", inputs, "A text cannot be chosen.");
    answer.item("pick", "pick", "pick", "export declare function pick(value: boolean): float64;");
    operation(answer, "pick");
    // Each of three inputs can have three types. That is more than 16 forms, so only their kinds are told.
    let wide: OmittedInput[] = [];
    for (let position: uint32 = 0; position < 3; position += 1) wide.add(eitherOf(["string", "float64", "boolean"], ["text", "number", "truth"]));
    answer.omitCall("pick.wide", null, "pick", wide, "Three values cannot be picked.");
    let pair: OmittedInput[] = [];
    pair.add(eitherOf(["string", "float64"], ["text", "number"]));
    pair.add(inputOf(null, "function"));
    answer.omitCall("pick.pair", null, "pick", pair, "A function cannot pick.");
    answer.omit("never", null, "never", "It has no form in Tsonic.");
    answer.type("NativeThing", "NativeThing", "NativeThing", "export declare class NativeThing implements ImplicitlyCopyable");
    answer.fact("NativeThing", "whole", 0, "category", "handle");
}
