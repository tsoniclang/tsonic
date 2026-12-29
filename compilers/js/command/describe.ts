// The steps of the reader about types, as calls of the answer.
import { Answer, Constant, OmittedInput, OmittedType } from "@command/project/answer";
import { Question } from "@command/project/question";
import { Reader } from "./reader";

export function describe(reader: mut<Reader>, question: Question, answer: mut<Answer>): void {
    if (question.uses.len() === 0) {
        return;
    }
    for (const use of question.uses) {
        reader.use(use.instance, use.folder, use.specifier, use.source);
        for (const name of use.names) {
            reader.name(name);
        }
    }
    for (const name of question.members) {
        reader.member(name);
    }
    reader.read(question.folder);
    while (reader.next()) {
        const word = reader.word();
        if (declared(reader, answer, word) || stated(reader, answer, word) || replied(reader, answer, word)) {
            continue;
        }
        if (word !== "call") {
            throw new Error(`The reader has the unknown step ${word}`);
        }
        const id = reader.text(0);
        const owner = reader.maybe(1);
        const name = reader.text(2);
        const reason = reader.text(3);
        answer.omitCall(id, owner, name, inputsOf(reader), reason);
    }
}

function declared(reader: Reader, answer: mut<Answer>, word: string): boolean {
    if (word === "module") {
        answer.module(reader.text(0), reader.text(1), reader.text(2), reader.text(3));
    } else if (word === "binding") {
        answer.binding(reader.text(0), reader.maybe(1), reader.text(2), reader.text(3), count(reader, 4));
    } else if (word === "item") {
        answer.item(reader.text(0), reader.text(1), reader.text(2), reader.text(3));
    } else if (word === "type") {
        answer.type(reader.text(0), reader.text(1), reader.text(2), reader.text(3));
    } else if (word === "member") {
        answer.member(reader.text(0), reader.text(1), reader.text(2));
    } else if (word === "refer") {
        answer.refer(reader.text(0), reader.text(1));
    } else if (word === "pass") {
        answer.pass(reader.text(0), reader.text(1));
    } else if (word === "omit") {
        answer.omit(reader.text(0), reader.maybe(1), reader.text(2), reader.text(3));
    } else {
        return false;
    }
    return true;
}

function count(reader: Reader, position: uint32): uint32 {
    return uint32(reader.number(position));
}

function stated(reader: Reader, answer: mut<Answer>, word: string): boolean {
    const id = word === "found" || word === "missing" || word === "call" ? "" : reader.text(0);
    if (word === "fact") {
        answer.fact(id, reader.text(1), count(reader, 2), reader.text(3), reader.text(4));
    } else if (word === "requires") {
        answer.requires(id, reader.text(1), count(reader, 2), reader.text(3), reader.maybe(4));
    } else if (word === "thread") {
        answer.thread(id, reader.text(1), count(reader, 2));
    } else if (word === "calls") {
        answer.calls(id, reader.text(1), count(reader, 2), reader.text(3));
    } else if (word === "allow") {
        answer.allows(id, count(reader, 1), constantAt(reader, 2));
    } else {
        return false;
    }
    return true;
}

function replied(reader: Reader, answer: mut<Answer>, word: string): boolean {
    if (word === "found") {
        answer.found(count(reader, 0), reader.text(1), reader.text(2));
    } else if (word === "missing") {
        answer.missing(count(reader, 0), reader.text(1));
    } else {
        return false;
    }
    return true;
}

function constantAt(reader: Reader, position: uint32): Constant {
    const form = reader.form(position);
    if (form === "text") {
        return reader.text(position);
    }
    return form === "truth" ? reader.truth(position) : reader.number(position);
}

// The steps from `input` to `end`.
function inputsOf(reader: mut<Reader>): OmittedInput[] {
    let inputs: OmittedInput[] = [];
    let types: OmittedType[] = [];
    let text: string | null = null;
    let kinds: string[] = [];
    let values: Constant[] = [];
    let started = false;
    let open = false;
    while (reader.next()) {
        const word = reader.word();
        if (word === "kind") {
            kinds.push(reader.text(0));
        } else if (word === "value") {
            values.push(constantAt(reader, 0));
        } else {
            if (open) {
                types.push(new OmittedType(text, move(values), move(kinds)));
            }
            values = [];
            kinds = [];
            open = word === "alternative";
            if (open) {
                text = reader.maybe(0);
            } else {
                if (started) {
                    inputs.push(new OmittedInput(move(types)));
                }
                types = [];
                started = true;
            }
            if (word === "end") {
                return move(inputs);
            }
        }
    }
    throw new Error("The reader did not end an omission");
}
