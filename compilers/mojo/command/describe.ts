// The rows of the reader as calls of the answer.
// Not here: reading a package (`libraries/describe`).
// Design: LLD 07 section 4, LLD 06 section 6.
import { Answer, OmittedInput } from "@command/project/answer";
import { Question, Use } from "@command/project/question";
import {
    DescribedFunction,
    DescribedHandle,
    DescribedModule,
    DescribedOmission,
    Descriptions,
    NotFound,
    Reader,
} from "../reader/describe";
import { None, Required, Unknown } from "../reader/conditions";
import { requirements } from "../reader/requirements";
import { has } from "../reader/homes";
import { pinned } from "../reader/standard";
import { Inspections } from "./inspection";
import { version } from "../reader/tool";

// Installed modules are common to the environment. Source imports are
// local to one installation, even when the canonical specifiers agree.
function request(use: Use): string {
    return use.source === null ? use.specifier : `${use.instance}/${use.specifier}`;
}

// One environment has one version of each package, so a module is read once for all packages that import it.
export function describe(reader: mut<Reader>, question: Question, answer: mut<Answer>): void {
    const installed = version(question.folder);
    if (installed !== pinned) {
        const reason =
            installed === ""
                ? `There is no Mojo here. This target needs ${pinned}.`
                : `This target needs Mojo ${pinned}, and ${installed} is installed.`;
        answer.refuse(
            "MOJO_VERSION",
            `${reason} Run pixi add mojo==${pinned}. See https://tsonic.org/handbook/mojo/build/`,
        );
        return;
    }
    let rows = new Descriptions(question.folder, reader.inputs, new Inspections(question.folder));
    const problem = requirements(question.libraries, rows.installation, reader.inputs);
    if (problem !== null) {
        answer.refuse("MOJO_DEPENDENCY", `Native requirements: https://tsonic.org/handbook/mojo/build/\n${problem}`);
        return;
    }
    let requests: uint32[] = [];
    let names = new Map<string, string[]>();
    for (let row: uint32 = 0; row < question.uses.len(); row += 1) {
        const use: borrow<Use> = question.uses[row];
        const key = request(use);
        if (!names.containsKey(key)) {
            names.set(key, []);
            requests.push(row);
        }
        for (const name of use.names) {
            if (!has(names[key], name)) {
                names[key].push(name);
            }
        }
    }
    let instances = new Map<string, string>();
    let missing = new Map<string, string>();
    for (const index of requests) {
        const use: borrow<Use> = question.uses[index];
        const key = request(use);
        const source = use.source;
        const found =
            source === null
                ? rows.read(use.specifier, names[key], reader)
                : rows.source(use.instance, use.specifier, source, names[key], reader);
        if (is<NotFound>(found)) {
            if (found.missingStandard) {
                answer.refuse("MOJO_LINK", found.reason);
                return;
            }
            missing.set(key, found.reason);
        } else {
            instances.set(key, found);
        }
    }
    rows.finish(reader);
    for (const entry of rows.modules) {
        module(entry.value, question, answer);
    }
    for (let row: uint32 = 0; row < question.uses.len(); row += 1) {
        const key = request(question.uses[row]);
        if (instances.containsKey(key)) {
            answer.found(row, instances[key], question.uses[row].specifier);
        } else {
            answer.missing(row, missing[key]);
        }
    }
}

function module(row: DescribedModule, question: Question, answer: mut<Answer>): void {
    answer.module(row.instance, row.specifier, row.module, row.identity.content);
    if (row.addresses) {
        const type = question.sourceType("pointer");
        answer.referSource("Pointer", type.instance, type.module, type.exported);
    }
    for (const binding of row.bindings.entries) {
        answer.binding(binding.id, binding.owner, binding.name, binding.form, binding.arity);
    }
    for (const entry of row.handles) {
        const handle: borrow<DescribedHandle> = entry.value;
        const id = handle.link.id;
        const native = `${row.module}.${handle.link.name}`;
        const shape = handle.source;
        if (shape === null) {
            const parameters = handle.link.phantom ? "<T>" : "";
            answer.type(id, handle.link.name, native, `export declare class ${handle.name}${parameters}`);
            if (handle.link.phantom) {
                answer.fact(id, "type", 0, "takes", "any");
                answer.fact(id, "type", 0, "storage", "absent");
            }
            answer.fact(id, "whole", 0, "category", "owner");
            answer.fact(id, "whole", 0, "release", "platform");
        } else {
            answer.type(
                id,
                handle.link.name,
                native,
                `export declare class ${handle.name}${shape.argumentsText} implements Copy`,
            );
            answer.fact(id, "whole", 0, "category", "handle");
            if (shape.identity) {
                answer.fact(id, "whole", 0, "identity", "yes");
            }
            for (let i: uint32 = 0; i < shape.count; i += 1) {
                answer.fact(id, "type", i, "takes", "any");
                answer.fact(id, "type", i, "storage", "stored");
            }
        }
        for (const item of handle.methods) {
            declare(item, true, answer);
        }
        for (const left of handle.omissions) {
            leave(left, id, answer);
        }
    }
    for (const item of row.functions) {
        declare(item, false, answer);
    }
    for (const given of row.passed) {
        answer.pass(given.key, given.value);
    }
    for (const left of row.omissions) {
        leave(left, null, answer);
    }
}

function leave(row: DescribedOmission, owner: string | null, answer: mut<Answer>): void {
    if (row.apart === null) {
        return answer.omit(row.id, owner, row.name, row.reason);
    }
    let inputs: OmittedInput[] = [];
    for (let position: uint32 = 0; position < row.apart; position += 1) {
        inputs.push(new OmittedInput([]));
    }
    answer.omitCall(row.id, owner, row.name, inputs, row.reason);
}

// Descriptions use written parameter positions. An instance receiver is a separate subject.
function bounded(row: DescribedFunction, method: boolean, answer: mut<Answer>): void {
    const form = row.boundary;
    if (method) {
        answer.fact(row.id, "receiver", 0, "escapes", "no");
    }
    if (form === "fresh" || form === "receiver") {
        answer.fact(row.id, "input", 0, "region", form);
    }
    if (form === "exclusive") {
        answer.fact(row.id, "input", 0, "guard", form);
    }
    if (form === "exclusive" || form === "mutex") {
        answer.fact(row.id, "input", 0, "escapes", "no");
    }
    if (form === "mutex" || form === "layout") {
        answer.fact(row.id, "type", 0, "takes", "any");
    }
}

function condition(row: DescribedFunction, answer: mut<Answer>): void {
    const fact = row.condition;
    if (is<Unknown>(fact)) {
        if (row.fromReceiver) {
            answer.requires(row.id, "whole", 0, "required", null);
        }
        return;
    }
    if (is<None>(fact)) {
        return answer.requires(row.id, "whole", 0, "nothing", null);
    }
    if (is<Required>(fact)) {
        return answer.requires(row.id, "whole", 0, "required", null);
    }
    const text = fact.text;
    if (text === null) {
        answer.requires(row.id, "whole", 0, "minimum", null);
    } else {
        answer.requires(row.id, "whole", 0, "text", text);
    }
}

function declare(row: DescribedFunction, method: boolean, answer: mut<Answer>): void {
    if (method) {
        answer.member(row.id, row.native, row.text);
    } else {
        answer.item(row.id, row.name, row.native, row.text);
    }
    answer.fact(row.id, "whole", 0, "fails", row.fails ? "yes" : "no");
    if (!row.boundary.isEmpty()) {
        return bounded(row, method, answer);
    }
    if (row.fromReceiver) {
        answer.fact(row.id, "receiver", 0, "escapes", "result");
    }
    answer.thread(row.id, row.anyThread ? "any" : "program", 0);
    if (row.resultKind) {
        answer.fact(row.id, "type", 0, "takes", "plain");
    }
    condition(row, answer);
    for (let position: uint32 = 0; position < row.changes.len(); position += 1) {
        const receiver = method && position === 0;
        const subject = receiver ? "receiver" : "input";
        const index: uint32 = method && !receiver ? position - 1 : position;
        if (!receiver) {
            answer.fact(row.id, subject, index, "keeps", "no");
        }
        answer.fact(row.id, subject, index, "escapes", "no");
        if (row.changes[position]) {
            answer.writes(row.id, subject, index, "replace", row.fails ? "replace" : "none");
        }
    }
}
