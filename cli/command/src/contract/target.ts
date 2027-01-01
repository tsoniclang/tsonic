// An invented target for the cases. It knows no platform: it takes the bytes of the frontend from the backend that runs it.
import type { InputBytes } from "@platform/input";
import { createList, rowAt, rowCount } from "@platform/list";
import type { ModuleRow } from "@public/program";
import { type Choice, select, Selection } from "@program/targets/publication/select";
import type { Assembly } from "@program/rows/program";
import { type NativeSlots, programModules } from "@index";
import { existsSync, readFileSync } from "node:fs";
import { join as joinPath } from "node:path";
import { shown } from "../package/sources";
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
    private notices: boolean;
    private build: boolean;
    private suffix: string;
    private unavailable: boolean;
    // Link each installation that supplied an explicitly imported file once.
    private linked: Set<string>;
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
        this.notices = false;
        this.build = false;
        this.suffix = ".native";
        this.unavailable = false;
        this.links = false;
        this.linked = new Set<string>();
        this.more = null;
        this.reads = null;
        this.requests = [];
        this.asked = 0;
    }

    name(): string {
        return "x";
    }
    program(): string {
        return "tsonic-x 1.0.0";
    }
    sourceEnding(): string {
        return this.suffix;
    }
    slots(): NativeSlots | null {
        return null;
    }
    input(content: owned<uint8[]>): InputBytes {
        return this.backend.input(move(content));
    }

    configure(this: mut<Invented<Backend>>, own: mut<Fields>, plan: mut<Plan>): void {
        this.build = plan.build;
        const notices = own.truth("notices");
        this.notices = notices !== null && notices.value;
        const suffix = own.text("suffix");
        if (suffix !== null) {
            this.suffix = suffix.text;
        }
        const unavailable = own.truth("unavailable");
        this.unavailable = unavailable !== null && unavailable.value;
        const flag = own.truth("flag");
        this.flag = flag !== null && flag.value;
        const links = own.truth("links");
        this.links = links !== null && links.value;
        const more = own.text("more");
        if (more !== null) {
            this.more = more.text;
        }
        const reads = own.text("reads");
        if (reads !== null) {
            this.reads = reads.text;
        }
        for (const request of own.texts("archives")) {
            this.requests.push(request.text);
        }
        const system = own.text("system");
        if (system !== null) {
            plan.system(system.text);
        }
        const wrapper = own.text("driver");
        if (wrapper !== null) {
            plan.driver(wrapper.text, "launch", "reports:driver", "startLoop");
            plan.driver(wrapper.text, "frame", "reports:driver", "frame");
        }
        const types = own.text("types");
        if (types !== null) {
            plan.sourceType(types.text, "address", "types:pointer", "Pointer");
        }
        readExports(own, plan);
        const entry = own.text("entry");
        if (entry !== null) {
            plan.entry(entry, "go");
        }
    }

    // Each line of the file `installed` has the instance and the folder of a package.
    installed(folder: string, application: boolean): Installed[] {
        let rows: Installed[] = [];
        const path = joinPath(folder, "installed");
        if (!existsSync(path)) {
            return this.backend.installed(folder, application);
        }
        for (const line of readFileSync(path, "utf8").split("\n")) {
            const words = line.split(" ");
            if (words.len() === 2) {
                rows.push(new Installed(words[0], joinPath(folder, words[1])));
            }
        }
        return move(rows);
    }

    // The library `lib:math` has `twice`, `choose`, which is left out for a text, and `never`, which cannot be used.
    describe(this: mut<Invented<Backend>>, question: Question, answer: mut<Answer>): void {
        if (question.build !== this.build) {
            throw new Error("Question changed the command");
        }
        this.asked += 1;
        if (this.unavailable) {
            const reason = question.library
                ? "The platform x cannot describe this source library."
                : "The platform x cannot describe this package.";
            return answer.refuse("X03", reason);
        }
        let known = false;
        let row: uint32 = 0;
        for (const use of question.uses) {
            const path = use.source;
            if (path !== null) {
                const name = readFileSync(path, "utf8").trim();
                if (this.links) {
                    this.linked.insert(use.instance);
                }
                const instance = `file@${use.instance}`;
                const id = `${instance}/${use.specifier}`;
                answer.module(instance, use.specifier, shown(path), name);
                answer.item(id, name, name, `export declare function ${name}(): int32;`);
                operation(answer, id);
                answer.found(row, instance, use.specifier);
            } else if (use.specifier === "lib:raw") {
                const pointer = question.sourceType("address");
                answer.module(library, "raw", "lib:raw", "1");
                answer.referSource("Address", pointer.instance, pointer.module, pointer.exported);
                answer.item("get", "Get", "Get", "export declare function Get(input: Address<int32>): int32;");
                operation(answer, "get");
                answer.found(row, library, "raw");
            } else if (use.specifier === "lib:math") {
                if (!known) {
                    math(answer);
                }
                known = true;
                answer.found(row, library, "math");
            } else {
                answer.missing(row, `The platform x has no ${use.specifier}.`);
            }
            row += 1;
        }
    }

    emit(this: mut<Invented<Backend>>, assembly: mut<Assembly>, plan: Plan, output: mut<Output>): void {
        for (const request of plan.imports) {
            if (!request.driver) {
                continue;
            }
            const selected = select(assembly, createList<Choice>());
            if (!is<Selection>(selected)) {
                output.fail(selected.reason);
                return;
            }
            output.text("driver.txt", selected.facts.driver.start === null ? "unused" : "selected");
            break;
        }
        for (const request of this.requests) {
            const parts = request.split(" ");
            const file = output.archive(parts[0], parts[1], parts[2], parts[3]);
            if (file === null) {
                return;
            }
        }
        const rows = programModules(assembly.program);
        let lines: string[] = [];
        for (let position: uint32 = 0; position < rowCount(rows); position += 1) {
            const row: borrow<ModuleRow> = rowAt(rows, position);
            lines.push(`${row.instance} ${row.module} ${row.path}`);
            if (row.module === "broken.ts") {
                output.text("partial.txt", "partial");
                output.fail("The test emitter failed.");
                return;
            }
            if (row.module === "refused.ts") {
                output.refuseAt(row.instance, row.module, 7, "X01", "The platform x cannot build this.");
            }
        }
        for (const instance of this.linked) {
            output.link(`native/${instance}`, instance);
        }
        for (const entry of plan.entries) {
            lines.push(`entry ${entry.module} ${entry.name}`);
        }
        lines.push(`flag ${this.flag}`);
        lines.push(`asked ${this.asked}`);
        output.text("modules.txt", `${lines.join("\n")}\n`);
        let bytes: uint8[] = [];
        bytes.push(65);
        bytes.push(10);
        output.bytes("deep/bytes.bin", move(bytes));
        output.copy("copied.txt", joinPath(plan.folder, "tsonic.json"));
        const more = this.more;
        if (more !== null) {
            output.text(more, "more\n");
        }
        const reads = this.reads;
        if (reads !== null) {
            output.uses(joinPath(plan.folder, reads));
        }
        if (this.notices) {
            if (plan.build !== this.build) {
                throw new Error("Emission changed the command");
            }
            output.notice("First notice.");
            output.notice("Second notice.");
            output.next(plan.build ? "Build complete." : "Unexpected build.");
        }
        output.next("Start it with x.");
    }

    setup(): string {
        return "example init";
    }
    handbook(): string {
        return "example";
    }
}

function operation(answer: mut<Answer>, id: string): void {
    answer.requires(id, "whole", 0, "nothing", null);
    answer.thread(id, "any", 0);
}

function inputOf(text: string | null, kind: string): OmittedInput {
    let kinds: string[] = [];
    kinds.push(kind);
    let types: OmittedType[] = [];
    types.push(new OmittedType(text, [], move(kinds)));
    return new OmittedInput(move(types));
}

function eitherOf(texts: string[], kinds: string[]): OmittedInput {
    let types: OmittedType[] = [];
    let position: uint32 = 0;
    for (const text of texts) {
        types.push(new OmittedType(text, [], [kinds[position]]));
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
    inputs.push(inputOf("string", "text"));
    answer.omitCall("choose.text", null, "choose", inputs, "A text cannot be chosen.");
    answer.item("pick", "pick", "pick", "export declare function pick(value: boolean): float64;");
    operation(answer, "pick");
    // Each of three inputs can have three types. That is more than 16 forms, so only their kinds are told.
    let wide: OmittedInput[] = [];
    for (let position: uint32 = 0; position < 3; position += 1) {
        wide.push(eitherOf(["string", "float64", "boolean"], ["text", "number", "truth"]));
    }
    answer.omitCall("pick.wide", null, "pick", wide, "Three values cannot be picked.");
    let pair: OmittedInput[] = [];
    pair.push(eitherOf(["string", "float64"], ["text", "number"]));
    pair.push(inputOf(null, "function"));
    answer.omitCall("pick.pair", null, "pick", pair, "A function cannot pick.");
    answer.omit("never", null, "never", "It has no form in Tsonic.");
    answer.type("NativeThing", "NativeThing", "NativeThing", "export declare class NativeThing implements Copy");
    answer.fact("NativeThing", "whole", 0, "category", "handle");
}
