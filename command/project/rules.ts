// The rules of functions and classes without a body, from `<name>.rules.json`, as calls of the frontend.
import { nameItem, nameItems, stateCalls, stateFact, stateNumber, stateRequires, stateThread, stateWrites } from "@index";
import type { SourceProject } from "@project/project";
import { Findings, FileText } from "../output/finding";
import { Fields } from "../settings/fields";
import type { Uses } from "../settings/package";
import { read } from "../settings/read";
import { ListValue, NumberValue, ObjectValue, Span, TextValue, TruthValue, Value, Wrong, placeOf } from "../settings/value";
import { Constant, allow } from "./answer";

const truths = ["fails", "failslater", "failsclose", "ends", "reenters", "identity", "equality", "device", "encoded", "devicePlace"];
const categories = ["value", "owner", "handle"];
const effects = ["none", "contents", "replace"];
const times = ["during", "later", "repeated", "foreign", "overlapping"];

// The module that the rules belong to, with exactly the text that was read.
export class Ruled {
    readonly instance: string;
    readonly module: string;
    readonly text: string;

    constructor(instance: string, module: string, text: string) {
        this.instance = instance;
        this.module = module;
        this.text = text;
    }

    id(name: string): string { return `${this.instance}/${this.module}#${name}`; }
}

// A file with rules, for a message about one of its names.
export class RulesFile {
    readonly ruled: Ruled;
    readonly file: FileText;

    constructor(ruled: owned<Ruled>, file: owned<FileText>) {
        this.ruled = move(ruled);
        this.file = move(file);
    }

    // The place of the name with this id, or `null` if the id is not from this file.
    place(id: string): Span | null {
        const value = read(this.file.text);
        if (is<Wrong>(value)) return null;
        const fields = new Fields(move(value), "");
        for (const name of fields.names()) if (this.ruled.id(name) === id) return fields.place(name);
        return null;
    }
}

// What a rule is about.
class Part {
    readonly id: string;
    readonly subject: string;
    readonly position: uint32;

    constructor(id: string, subject: string, position: uint32) {
        this.id = id;
        this.subject = subject;
        this.position = position;
    }
}

function has(words: Slice<string>, word: string): boolean {
    for (const other of words) if (other === word) return true;
    return false;
}

function yes(value: boolean): string { return value ? "yes" : "no"; }

export function stateRules(project: mut<SourceProject>, ruled: Ruled, file: FileText, findings: mut<Findings>, uses: Uses): void {
    const value = read(file.text);
    if (is<Wrong>(value)) {
        findings.wrong(file, value);
        return;
    }
    let fields = new Fields(move(value), "");
    const names = fields.names();
    nameItems(project, ruled.instance, ruled.module, ruled.text);
    for (const name of names) nameItem(project, name, ruled.id(name));
    for (const name of names) {
        let row = fields.object(name);
        if (row === null) continue;
        whole(project, row, ruled.id(name), uses);
        row.finish();
        fields.absorb(row);
    }
    findings.fields(file, fields);
}

function whole(project: mut<SourceProject>, row: mut<Fields>, id: string, uses: Uses): void {
    for (const name of truths) {
        const value = row.truth(name);
        if (value !== null) stateFact(project, id, "whole", 0, name, yes(value.value));
    }
    for (const key of ["deviceRole", "deviceFeature", "runtime", "callsThroughResult"]) {
        const value = row.text(key);
        if (value !== null) stateFact(project, id, "whole", 0, key, value.text);
    }
    foreign(project, row, id, uses);
    const category = word(row, "category", categories);
    if (category !== null) stateFact(project, id, "whole", 0, "category", category);
    const release = word(row, "release", ["platform", "finish"]);
    if (release !== null) stateFact(project, id, "whole", 0, "release", release);
    crossing(project, row, id, "sendable");
    crossing(project, row, id, "shareable");
    requires(project, row, new Part(id, "whole", 0));
    thread(project, row, id);
    let receiver = row.object("receiver");
    if (receiver !== null) {
        input(project, receiver, new Part(id, "receiver", 0));
        receiver.finish();
        row.absorb(receiver);
    }
    types(project, row, id);
    each(project, row, id, "inputs");
    each(project, row, id, "result");
}

function foreign(project: mut<SourceProject>, row: mut<Fields>, id: string, uses: Uses): void {
    let link = row.object("foreign");
    if (link === null) return;
    if (link.has("module") || link.has("name")) {
        const module = link.text("module");
        const name = link.text("name");
        if (module === null || name === null) refuseAt(row, "foreign", "A platform function needs module and name.");
        else {
            stateFact(project, id, "whole", 0, "foreignModule", module.text);
            stateFact(project, id, "whole", 0, "foreignName", name.text);
        }
    } else {
        const symbol = link.text("symbol");
        const archive = link.text("archive");
        if (symbol === null || archive === null) refuseAt(row, "foreign", "A foreign link needs archive and symbol.");
        else if (!uses.archives.has(archive.text)) link.refuse(archive.at, `The package declares no archive named ${archive.text}.`);
        else {
            stateFact(project, id, "whole", 0, "foreignSymbol", symbol.text);
            stateFact(project, id, "whole", 0, "foreignArchive", archive.text);
        }
    }
    link.finish();
    row.absorb(link);
}

// Whether a value of the class can go to another thread, or be read there: true, false, or "if".
function crossing(project: mut<SourceProject>, row: mut<Fields>, id: string, name: string): void {
    const at = row.place(name);
    const value = row.take(name);
    if (value === null) return;
    if (is<TruthValue>(value)) {
        stateFact(project, id, "whole", 0, name, yes(value.value));
        return;
    }
    if (is<TextValue>(value)) {
        if (value.text === "if") {
            stateFact(project, id, "whole", 0, name, "if");
            return;
        }
    }
    row.refuse(at, `The field ${name} is true, false or if.`);
}

// The rules of each type parameter.
function types(project: mut<SourceProject>, row: mut<Fields>, id: string): void {
    const list = row.list("types");
    if (list === null) return;
    let items = move(list);
    let position = items.items.count;
    while (position > 0) {
        position -= 1;
        const item = items.items.remove(position);
        const at = placeOf(item);
        if (is<ObjectValue>(item)) {
            let fields = new Fields(move(item), "");
            const takes = word(fields, "takes", ["plain", "any"]);
            if (takes !== null) stateFact(project, id, "type", position, "takes", takes);
            fields.finish();
            row.absorb(fields);
        } else row.refuse(at, "The rules of a type parameter are an object.");
    }
}

// The rules of each input, or of each input of the functions that the result has.
function each(project: mut<SourceProject>, row: mut<Fields>, id: string, name: string): void {
    const list = row.list(name);
    if (list === null) return;
    const result = name === "result";
    let items = move(list);
    let position = items.items.count;
    while (position > 0) {
        position -= 1;
        const item = items.items.remove(position);
        const at = placeOf(item);
        if (is<ObjectValue>(item)) {
            let fields = new Fields(move(item), "");
            if (result) called(project, fields, new Part(id, "result", position));
            else input(project, fields, new Part(id, "input", position));
            fields.finish();
            row.absorb(fields);
        } else row.refuse(at, result ? "The rules of an input of the result are an object." : "The rules of an input are an object.");
    }
}

// What is stated about a function that the platform gets.
function called(project: mut<SourceProject>, row: mut<Fields>, part: Part): void {
    const accepts = word(row, "accepts", ["no", "native", "passes", "kernel"]);
    if (accepts !== null) stateFact(project, part.id, part.subject, part.position, "accepts", accepts);
    const calls = words(row, "calls", times);
    if (calls === null) return;
    if (calls.count === 0) stateCalls(project, part.id, part.subject, part.position, "never");
    for (const how of calls) stateCalls(project, part.id, part.subject, part.position, how);
}

function input(project: mut<SourceProject>, row: mut<Fields>, part: Part): void {
    const bytes = row.number("byteCount");
    if (bytes !== null) stateFact(project, part.id, part.subject, part.position, "byteCount", bytes.digits);
    const keeps = row.truth("keeps");
    if (keeps !== null) stateFact(project, part.id, part.subject, part.position, "keeps", yes(keeps.value));
    const escapes = word(row, "escapes", ["no", "result"]);
    if (escapes !== null) stateFact(project, part.id, part.subject, part.position, "escapes", escapes);
    called(project, row, part);
    const writes = words(row, "writes", effects);
    if (writes !== null) {
        if (writes.count === 2) stateWrites(project, part.id, part.subject, part.position, writes[0], writes[1]);
        else refuseAt(row, "writes", "The field writes has two values: after success and after an error.");
    }
    requires(project, row, part);
    const values = row.list("values");
    if (values === null) return;
    for (const value of values.items) {
        if (is<NumberValue>(value)) {
            stateNumber(project, part.id, part.position, value.digits);
            continue;
        }
        const constant = constantOf(value);
        if (constant === null) row.refuse(placeOf(value), "A value is a text, a number, true or false.");
        else allow(project, part.id, part.position, constant);
    }
}

function constantOf(value: Value): Constant | null {
    if (is<TextValue>(value)) return value.text;
    if (is<TruthValue>(value)) return value.value;
    return null;
}

function refuseAt(row: mut<Fields>, name: string, sentence: string): void {
    const at = row.place(name);
    row.refuse(at, sentence);
}

// One word of a list, or `null` without the field.
function word(row: mut<Fields>, name: string, allowed: Slice<string>): string | null {
    const value = row.text(name);
    if (value === null) return null;
    if (has(allowed, value.text)) return value.text;
    row.refuse(value.at, `The field ${name} cannot be ${value.text}.`);
    return null;
}

function words(row: mut<Fields>, name: string, allowed: Slice<string>): string[] | null {
    const list = row.list(name);
    if (list === null) return null;
    let result: string[] = [];
    for (const item of list.items) {
        if (is<TextValue>(item)) {
            if (has(allowed, item.text)) {
                result.add(item.text);
                continue;
            }
        }
        row.refuse(placeOf(item), `This cannot stand in the field ${name}.`);
    }
    return move(result);
}

function requires(project: mut<SourceProject>, row: mut<Fields>, part: Part): void {
    const at = row.place("requires");
    const value = row.take("requires");
    if (value === null) return;
    if (is<TextValue>(value)) {
        if (value.text === "nothing" || value.text === "minimum") {
            stateRequires(project, part.id, part.subject, part.position, value.text, null);
            return;
        }
    } else if (is<ObjectValue>(value)) {
        let fields = new Fields(move(value), "requires.");
        const text = fields.text("text");
        fields.finish();
        row.absorb(fields);
        if (text !== null) stateRequires(project, part.id, part.subject, part.position, "text", text.text);
        return;
    }
    row.refuse(at, "The field requires is nothing, minimum or an object with the field text.");
}

function thread(project: mut<SourceProject>, row: mut<Fields>, id: string): void {
    const at = row.place("thread");
    const value = row.take("thread");
    if (value === null) return;
    if (is<TextValue>(value)) {
        if (value.text === "any" || value.text === "program") {
            stateThread(project, id, value.text, 0);
            return;
        }
    } else if (is<ObjectValue>(value)) {
        let fields = new Fields(move(value), "thread.");
        const digits = fields.number("input");
        fields.finish();
        row.absorb(fields);
        const position = digits === null ? null : uint32.parse(digits.digits);
        if (position !== null) {
            stateThread(project, id, "input", position);
            return;
        }
    }
    row.refuse(at, "The field thread is any, program or an object with the number of an input.");
}
