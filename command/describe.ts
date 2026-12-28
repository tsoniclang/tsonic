import { Answer, OmittedInput, OmittedType } from "@command/project/answer";
import { Question, Use } from "@command/project/question";
import { mismatch } from "../libraries/cargo";
import { Reader } from "../libraries/describe";
import { Fact, InputShape, Item, Library, Omission } from "../libraries/links";
import { handbook } from "./project";

function state(answer: mut<Answer>, id: string, fact: Fact): void {
    const subject = fact.subject;
    const index = fact.position;
    if (fact.name === "requires") {
        answer.requires(id, subject, index, fact.value, fact.value === "text" ? fact.other : null);
    } else if (fact.name === "thread") answer.thread(id, fact.value, index);
    else if (fact.name === "writes") answer.writes(id, subject, index, fact.value, fact.other);
    else if (fact.name === "calls") answer.calls(id, subject, index, fact.value);
    else answer.fact(id, subject, index, fact.name, fact.value);
}

function declare(answer: mut<Answer>, item: Item): void {
    if (item.type) answer.type(item.id, item.name, item.path, item.text);
    else if (!item.owner.isEmpty) answer.member(item.id, item.path, item.text);
    else answer.item(item.id, item.name, item.path, item.text);
    for (const fact of item.facts) state(answer, item.id, fact);
}

function omit(answer: mut<Answer>, row: Item | Omission, reason: string): void {
    const owner = row.owner.isEmpty ? null : row.owner;
    const signature: borrow<InputShape[] | null> = row.signature;
    if (signature === null) return answer.omit(row.id, owner, row.name, reason);
    let inputs: OmittedInput[] = [];
    for (const input of signature) {
        let kinds: string[] = [];
        const kind = input.kind;
        if (kind !== null) kinds.add(kind);
        const types: OmittedType[] = [new OmittedType(input.text, [], move(kinds))];
        inputs.add(new OmittedInput(move(types)));
    }
    answer.omitCall(row.id, owner, row.name, inputs, reason);
}

function reference(answer: mut<Answer>, name: string, id: string, exported: boolean): void {
    if (exported) answer.pass(name, id);
    else answer.refer(name, id);
}

class Request {
    readonly folder: string;
    readonly module: string;
    names: string[];
    queued: boolean;
    all: boolean;
    index: uint32 | null;

    constructor(folder: string, module: string) {
        this.folder = folder;
        this.module = module;
        this.names = [];
        this.queued = false;
        this.all = false;
        this.index = null;
    }
}

class Sources {
    private pending: uint32[];
    private lookup: Map<string, uint32>;
    private queue: Request[];
    private modules: Library[];
    private known: Map<string, uint32>;

    constructor() {
        this.pending = [];
        this.lookup = new Map<string, uint32>();
        this.queue = [];
        this.modules = [];
        this.known = new Map<string, uint32>();
    }

    ask(this: mut<Sources>, folder: string, module: string, name: string): void {
        const key = folder + "\u0000" + module;
        let index = this.lookup.get(key);
        if (index === null) {
            index = this.queue.count;
            this.lookup.set(key, index);
            this.queue.add(new Request(folder, module));
        }
        if (this.queue[index].all) return;
        if (name.isEmpty) this.queue[index].all = true;
        else {
            for (const previous of this.queue[index].names) if (previous === name) return;
            this.queue[index].names.add(name);
        }
        if (!this.queue[index].queued) {
            this.pending.add(index);
            this.queue[index].queued = true;
        }
    }

    read(this: mut<Sources>, reader: mut<Reader>, answer: mut<Answer>): boolean {
        for (let step: uint32 = 0; step < this.pending.count; step += 1) {
            const i = this.pending[step];
            this.queue[i].queued = false;
            const folder = this.queue[i].folder;
            const module = this.queue[i].module;
            let lib = this.queue[i].all ? reader.read(folder, module) : reader.select(folder, module, this.queue[i].names);
            if (!lib.error.isEmpty) {
                answer.refuse(lib.code, lib.error);
                return false;
            }
            const key = lib.instance + "\u0000" + lib.module;
            const known = this.known.get(key);
            if (known !== null && this.queue[i].index === null) {
                this.queue[i].index = known;
                const original = this.modules[known].module;
                if (this.queue[i].all) this.ask(folder, original, "");
                else {
                    let names: string[] = [];
                    for (const name of this.queue[i].names) names.add(name);
                    for (const name of names) this.ask(folder, original, name);
                }
                continue;
            }
            this.queue[i].index = known ?? this.modules.count;
            if (known === null) this.known.set(key, this.modules.count);
            for (const row of lib.references) this.ask(folder, row.module, row.name);
            for (const row of lib.forwards) this.ask(folder, row.module, row.target);
            if (known === null) this.modules.add(move(lib));
            else this.modules[known] = move(lib);
        }
        return true;
    }

    find(folder: string, module: string): uint32 | null {
        const index = this.lookup.get(folder + "\u0000" + module);
        return index === null ? null : this.queue[index].index;
    }

    forwarded(folder: string, module: string, name: string): string | null {
        let at = this.find(folder, module);
        let wanted = name;
        for (let i: uint32 = 0; i < this.modules.count && at !== null; i += 1) {
            const lib: borrow<Library> = this.modules[at];
            for (const item of lib.items) {
                if (item.owner.isEmpty && item.name === wanted) return item.id;
            }
            for (const row of lib.references) {
                if (row.exported && row.name === wanted) return row.id;
            }
            at = null;
            for (const row of lib.forwards) {
                if (!row.exported || row.name !== wanted) continue;
                at = this.find(folder, row.module);
                wanted = row.target;
                break;
            }
        }
        return null;
    }

    // A dependent signature has no form if one of its requirements has
    // no form. Carry this to its users before answering the compiler.
    private omitted(): Map<string, string> {
        let unavailable = new Map<string, string>();
        let users = new Map<string, string[]>();
        let work: string[] = [];
        for (const lib of this.modules) {
            for (const gap of lib.omissions) {
                unavailable.set(gap.id, gap.reason);
                work.add(gap.id);
            }
            for (const item of lib.items) {
                for (const path of item.dependencies) {
                    const id = lib.instance + "::" + path;
                    if (!users.has(id)) users.set(id, []);
                    users[id].add(item.id);
                }
            }
        }
        for (let i: uint32 = 0; i < work.count; i += 1) {
            const key = work[i];
            if (!users.has(key)) continue;
            for (const id of users[key]) {
                if (unavailable.has(id)) continue;
                unavailable.set(id, unavailable[key]);
                work.add(id);
            }
        }
        return move(unavailable);
    }

    write(question: Question, answer: mut<Answer>): void {
        const omissions = this.omitted();
        let sent = new Set<uint32>();
        for (const request of this.queue) {
            const index = request.index;
            if (index === null || !sent.add(index)) continue;
            const lib: borrow<Library> = this.modules[index];
            answer.module(lib.instance, lib.module, lib.module, lib.content);
            for (const item of lib.items) {
                if (!item.pointer || omissions.has(item.id) || omissions.has(item.owner)) continue;
                answer.referRole("Pointer", "pointer.Pointer");
                break;
            }
            for (const item of lib.items) {
                if (!item.owner.isEmpty && omissions.has(item.owner)) continue;
                const issue = omissions.get(item.id);
                if (issue === null) declare(answer, item);
                else omit(answer, item, issue);
            }
            for (const omitted of lib.omissions) {
                if (!omitted.owner.isEmpty && omissions.has(omitted.owner)) continue;
                omit(answer, omitted, omitted.reason);
            }
            for (const row of lib.references) {
                if (!omissions.has(row.id)) reference(answer, row.name, row.id, row.exported);
            }
            for (const row of lib.forwards) {
                const id = this.forwarded(request.folder, row.module, row.target);
                if (id === null) return answer.refuse("RUST_LINK", "Unresolved crate export " + row.module + "::" + row.target);
                if (!omissions.has(id)) reference(answer, row.name, id, row.exported);
            }
        }
        for (let i: uint32 = 0; i < question.uses.count; i += 1) {
            const use: borrow<Use> = question.uses[i];
            const index = this.find(use.folder, use.specifier);
            if (index === null) answer.missing(i, "No Rust file for module " + use.specifier);
            else answer.found(i, this.modules[index].instance, this.modules[index].module);
        }
    }
}

export function describe(reader: mut<Reader>, question: Question, answer: mut<Answer>): void {
    if (question.library && question.uses.count === 0) return;
    const reason = mismatch(question.folder, reader.files);
    if (reason !== null) return answer.refuse("RUST_VERSION", reason + "\n" + handbook);
    reader.partial = true;
    for (const name of question.members) reader.members.add(name);
    let sources = new Sources();
    for (const use of question.uses) {
        // A package prefix can reach us when shared did not find the module.
        if (use.specifier.replaceAll("::", "").contains(":")) continue;
        if (use.names.count === 0) sources.ask(use.folder, use.specifier, "");
        for (const name of use.names) sources.ask(use.folder, use.specifier, name);
    }
    if (sources.read(reader, answer)) sources.write(question, answer);
}
