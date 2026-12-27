// The rows of the reader as calls of the answer.
// Not here: reading a package (`libraries/describe`).
// Design: LLD 07 section 4, LLD 06 section 6.
import { Answer, OmittedInput } from "@command/project/answer";
import { Question } from "@command/project/question";
import { DescribedFunction, DescribedModule, DescribedOmission, Descriptions, NotFound, Reader } from "../libraries/describe";
import { Installation } from "../libraries/find";
import { requirements } from "../libraries/requirements";
import { has } from "../libraries/homes";
import { pinned } from "../libraries/standard";
import { version } from "../libraries/tool";

// One environment has one version of each package, so a module is read once for all packages that import it.
export function describe(reader: mut<Reader>, question: Question, answer: mut<Answer>): void {
    const installed = version(question.folder);
    if (installed !== pinned) {
        const reason = installed === "" ? `There is no Mojo here. This target needs ${pinned}.`
            : `This target needs Mojo ${pinned}, and ${installed} is installed.`;
        answer.refuse("MOJO_VERSION", `${reason} Run pixi add mojo==${pinned}. See https://tsonic.org/handbook/mojo/build/`);
        return;
    }
    const installation = new Installation(question.folder, reader.inputs);
    const problem = requirements(question.libraries, installation, reader.inputs);
    if (problem !== null) return answer.refuse("MOJO_DEPENDENCY", `Native requirements: https://tsonic.org/handbook/mojo/build/\n${problem}`);
    let specifiers: string[] = [];
    let names = new Map<string, string[]>();
    for (const use of question.uses) {
        if (!names.has(use.specifier)) {
            names.set(use.specifier, []);
            specifiers.add(use.specifier);
        }
        for (const name of use.names) if (!has(names[use.specifier], name)) names[use.specifier].add(name);
    }
    let rows = new Descriptions(question.folder);
    let instances = new Map<string, string>();
    let missing = new Map<string, string>();
    for (const specifier of specifiers) {
        const found = rows.read(specifier, names[specifier], installation, reader);
        if (is<NotFound>(found)) {
            missing.set(specifier, found.reason);
            continue;
        }
        instances.set(specifier, found);
    }
    for (const entry of rows.modules) module(entry.value, answer);
    for (let row: uint32 = 0; row < question.uses.count; row += 1) {
        const specifier = question.uses[row].specifier;
        if (instances.has(specifier)) answer.found(row, instances[specifier], specifier);
        else answer.missing(row, missing[specifier]);
    }
}

function module(row: DescribedModule, answer: mut<Answer>): void {
    answer.module(row.instance, row.module, row.module, row.content);
    for (const item of row.functions) declare(item, answer);
    for (const given of row.passed) answer.pass(given.key, given.value);
    for (const left of row.omissions) leave(left, answer);
}

function leave(row: DescribedOmission, answer: mut<Answer>): void {
    if (row.apart === null) return answer.omit(row.id, null, row.name, row.reason);
    let inputs: OmittedInput[] = [];
    for (let position: uint32 = 0; position < row.apart; position += 1) inputs.add(new OmittedInput([]));
    answer.omitCall(row.id, null, row.name, inputs, row.reason);
}

function declare(row: DescribedFunction, answer: mut<Answer>): void {
    answer.item(row.id, row.name, row.native, row.text);
    answer.fact(row.id, "whole", 0, "fails", row.fails ? "yes" : "no");
    answer.thread(row.id, "program", 0);
    if (row.condition === null) answer.requires(row.id, "whole", 0, "nothing", null);
    else answer.requires(row.id, "whole", 0, "text", row.condition);
    for (let position: uint32 = 0; position < row.changes.count; position += 1) {
        answer.fact(row.id, "input", position, "keeps", "no");
        answer.fact(row.id, "input", position, "escapes", "no");
        if (row.changes[position]) answer.writes(row.id, "input", position, "replace", row.fails ? "replace" : "none");
    }
}
