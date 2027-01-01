// The answer of a target about its libraries. Every row goes to the frontend at once.
import {
    declareBinding,
    declareItem,
    declareMember,
    declareType,
    describeModule,
    omitItem,
    omittedInput,
    omittedKind,
    passOn,
    referSource,
    referTo,
    stateCalls,
    stateFact,
    stateNumber,
    stateRequires,
    stateText,
    stateThread,
    stateTruth,
    stateWrites,
} from "@index";
import type { SourceProject } from "@project/project";
import { Findings } from "../output/finding";
import { settingsName } from "../settings/package";

// The module for a row of the question, or the reason that there is none.
export class Reply {
    readonly row: uint32;
    readonly instance: string;
    readonly module: string;
    readonly reason: string | null;

    constructor(row: uint32, instance: owned<string>, module: owned<string>, reason: owned<string | null>) {
        this.row = row;
        this.instance = instance;
        this.module = module;
        this.reason = reason;
    }
}

export type Constant = string | float64 | boolean;

// One type that an input of something omitted can have: its text with the values that are allowed, or `null` if it has no
// text in Tsonic, and the kinds of its values in any case.
export class OmittedType {
    readonly text: string | null;
    readonly values: Constant[];
    readonly kinds: string[];

    constructor(text: owned<string | null>, values: owned<Constant[]>, kinds: owned<string[]>) {
        this.text = text;
        this.values = move(values);
        this.kinds = move(kinds);
    }
}

export class OmittedInput {
    readonly types: OmittedType[];
    constructor(types: owned<OmittedType[]>) {
        this.types = move(types);
    }
}

// The most omissions for one of the target.
const mostChoices: uint32 = 16;
const kindCount: uint32 = 6;

export class Answer {
    private project: mut<SourceProject, project>;
    private replies: Reply[];
    private findings: mut<Findings, findings>;

    constructor(project: mut<SourceProject>, findings: mut<Findings>) {
        this.findings = findings;
        this.project = project;
        this.replies = [];
    }

    // A missing prerequisite affects the entire question, even if the program imports nothing.
    refuse(this: mut<Answer>, code: string, sentence: string): void {
        this.findings.add(settingsName, code, sentence);
    }

    found(this: mut<Answer>, row: uint32, instance: string, module: string): void {
        this.replies.push(new Reply(row, instance, module, null));
    }
    missing(this: mut<Answer>, row: uint32, reason: string): void {
        this.replies.push(new Reply(row, "", "", reason));
    }

    // The replies so far. They are not in it any more.
    taken(this: mut<Answer>): Reply[] {
        let replies: Reply[] = [];
        while (true) {
            const last = this.replies.pop();
            if (last === null) {
                return move(replies);
            }
            replies.push(move(last));
        }
    }

    module(this: mut<Answer>, instance: string, module: string, native: string, content: string): void {
        describeModule(this.project, instance, module, native, content);
    }

    binding(this: mut<Answer>, id: string, owner: string | null, name: string, form: string, arity: uint32): void {
        declareBinding(this.project, id, owner, name, form, arity);
    }
    item(this: mut<Answer>, id: string, name: string, native: string, text: string): void {
        declareItem(this.project, id, name, native, text);
    }
    type(this: mut<Answer>, id: string, name: string, native: string, head: string): void {
        declareType(this.project, id, name, native, head);
    }
    member(this: mut<Answer>, id: string, native: string, text: string): void {
        declareMember(this.project, id, native, text);
    }
    refer(this: mut<Answer>, name: string, id: string): void {
        referTo(this.project, name, id);
    }
    referSource(this: mut<Answer>, name: string, instance: string, module: string, exported: string): void {
        referSource(this.project, name, instance, module, exported);
    }
    pass(this: mut<Answer>, name: string, id: string): void {
        passOn(this.project, name, id);
    }

    fact(this: mut<Answer>, id: string, subject: string, position: uint32, fact: string, value: string): void {
        stateFact(this.project, id, subject, position, fact, value);
    }

    writes(this: mut<Answer>, id: string, subject: string, position: uint32, success: string, error: string): void {
        stateWrites(this.project, id, subject, position, success, error);
    }

    calls(this: mut<Answer>, id: string, subject: string, position: uint32, how: string): void {
        stateCalls(this.project, id, subject, position, how);
    }

    requires(
        this: mut<Answer>,
        id: string,
        subject: string,
        position: uint32,
        condition: string,
        text: string | null,
    ): void {
        stateRequires(this.project, id, subject, position, condition, text);
    }

    thread(this: mut<Answer>, id: string, place: string, position: uint32): void {
        stateThread(this.project, id, place, position);
    }

    allows(this: mut<Answer>, id: string, position: uint32, value: Constant): void {
        allow(this.project, id, position, value);
    }

    // Something whose inputs are not known, or that has none.
    omit(this: mut<Answer>, id: string, owner: string | null, name: string, reason: string): void {
        omitItem(this.project, id, owner, name, null, reason);
    }

    // A function or a method. It becomes one omission for each choice of the types of its inputs.
    omitCall(
        this: mut<Answer>,
        id: string,
        owner: string | null,
        name: string,
        inputs: OmittedInput[],
        reason: string,
    ): void {
        const choices = new Choices(inputs);
        for (let number: uint32 = 0; number < choices.count; number += 1) {
            const own = number === 0 ? id : `${id}.${number}`;
            omitItem(this.project, own, owner, name, inputs.len(), reason);
            for (let position: uint32 = 0; position < inputs.len(); position += 1) {
                know(this.project, own, position, choices.at(inputs, number, position));
            }
        }
    }
}

export function allow(project: mut<SourceProject>, id: string, position: uint32, value: Constant): void {
    if (is<string>(value)) {
        stateText(project, id, position, value);
    } else if (is<boolean>(value)) {
        stateTruth(project, id, position, value);
    } else {
        stateNumber(project, id, position, `${value}`);
    }
}

// What is known of one input in one omission.
function know(project: mut<SourceProject>, id: string, position: uint32, known: OmittedType): void {
    const text = known.text;
    if (text === null) {
        if (everything(known.kinds)) {
            return;
        }
        for (const kind of known.kinds) {
            omittedKind(project, id, position, kind);
        }
        return;
    }
    omittedInput(project, id, position, text);
    for (const value of known.values) {
        allow(project, id, position, value);
    }
}

// An input that can be anything is not known. `null` is a kind that an unknown one can have too.
function everything(kinds: string[]): boolean {
    let count: uint32 = 0;
    for (const kind of kinds) {
        if (kind !== "null") {
            count += 1;
        }
    }
    return count >= kindCount;
}

// For each input the types that an omission can name. The kinds of all types without a text are one choice together.
class Choices {
    private lists: uint32[];
    readonly count: uint32;

    constructor(inputs: OmittedInput[]) {
        let lists: uint32[] = [];
        let count: uint32 = 1;
        for (const input of inputs) {
            const size = alternatives(input);
            lists.push(size);
            count = count > mostChoices ? count : count * size;
        }
        // With too many of them, the kinds of all types stand for an input. This can rule out more, but never less.
        const wide = count > mostChoices;
        for (let position: uint32 = 0; wide && position < lists.len(); position += 1) {
            lists[position] = 1;
        }
        this.lists = move(lists);
        this.count = wide ? 1 : count;
    }

    at(inputs: OmittedInput[], number: uint32, position: uint32): OmittedType {
        let left = number;
        for (let before: uint32 = 0; before < position; before += 1) {
            left = left / this.lists[before];
        }
        const chosen = left % this.lists[position];
        const input: borrow<OmittedInput> = inputs[position];
        if (this.lists[position] === alternatives(input)) {
            let index: uint32 = 0;
            for (const row of input.types) {
                if (row.text === null) {
                    continue;
                }
                if (index === chosen) {
                    return copied(row);
                }
                index += 1;
            }
            if (input.types.len() === 0) {
                return new OmittedType("never", [], []);
            }
            return new OmittedType(null, [], kindsOf(input, true));
        }
        return new OmittedType(null, [], kindsOf(input, false));
    }
}

function alternatives(input: OmittedInput): uint32 {
    let texts: uint32 = 0;
    for (const row of input.types) {
        if (row.text !== null) {
            texts += 1;
        }
    }
    return texts === input.types.len() && texts > 0 ? texts : texts + 1;
}

function copied(row: OmittedType): OmittedType {
    let values: Constant[] = [];
    for (const value of row.values) {
        values.push(value);
    }
    return new OmittedType(row.text, move(values), []);
}

// The kinds of the types of an input, or only of those without a text.
function kindsOf(input: OmittedInput, unwritten: boolean): string[] {
    let known = new Set<string>();
    let kinds: string[] = [];
    for (const row of input.types) {
        if (unwritten && row.text !== null) {
            continue;
        }
        for (const kind of row.kinds) {
            if (known.insert(kind)) {
                kinds.push(kind);
            }
        }
    }
    return move(kinds);
}
