import { realpathSync } from "node:fs";
import { replace as takeNames } from "common:ownership";
import { Answer, OmittedInput, OmittedType } from "@command/project/answer";
import { Question, Use } from "@command/project/question";
import { mismatch } from "../reader/cargo";
import { dependency } from "../reader/tool";
import { Reader, applicationModules, installedSource, standard } from "../reader/describe";
import { Binding, Fact, Forward, InputShape, Item, Library, Omission } from "../reader/links";
import { CargoEdges, addition, handbook } from "./project";

function state(answer: mut<Answer>, id: string, fact: Fact): void {
    const subject = fact.subject;
    const index = fact.position;
    if (fact.name === "requires") {
        answer.requires(id, subject, index, fact.value, fact.value === "text" ? fact.other : null);
    } else if (fact.name === "thread") {
        answer.thread(id, fact.value, index);
    } else if (fact.name === "writes") {
        answer.writes(id, subject, index, fact.value, fact.other);
    } else if (fact.name === "calls") {
        answer.calls(id, subject, index, fact.value);
    } else {
        answer.fact(id, subject, index, fact.name, fact.value);
    }
}

function declare(answer: mut<Answer>, item: Item): void {
    if (item.type) {
        answer.type(item.id, item.name, item.path, item.text);
    } else if (!item.owner.isEmpty()) {
        answer.member(item.id, item.path, item.text);
    } else {
        answer.item(item.id, item.name, item.path, item.text);
    }
    for (const fact of item.facts) {
        state(answer, item.id, fact);
    }
}

function omit(answer: mut<Answer>, row: Item | Omission, reason: string): void {
    const owner = row.owner.isEmpty() ? null : row.owner;
    const signature: borrow<InputShape[] | null> = row.signature;
    if (signature === null) {
        return answer.omit(row.id, owner, row.name, reason);
    }
    let inputs: OmittedInput[] = [];
    for (const input of signature) {
        let kinds: string[] = [];
        const kind = input.kind;
        if (kind !== null) {
            kinds.push(kind);
        }
        const types: OmittedType[] = [new OmittedType(input.text, [], move(kinds))];
        inputs.push(new OmittedInput(move(types)));
    }
    answer.omitCall(row.id, owner, row.name, inputs, reason);
}

function reference(answer: mut<Answer>, name: string, id: string, exported: boolean): void {
    if (exported) {
        answer.pass(name, id);
    } else {
        answer.refer(name, id);
    }
}

class Request {
    readonly folder: string;
    readonly module: string;
    names: string[];
    queued: boolean;
    all: boolean;
    library: Library | null;

    constructor(folder: owned<string>, module: owned<string>) {
        this.folder = folder;
        this.module = module;
        this.names = [];
        this.queued = false;
        this.all = false;
        this.library = null;
    }
}

class Sources {
    private readonly application: string;
    private edges: CargoEdges;
    private pending: uint32[];
    private lookup: Map<string, uint32>;
    private queue: Request[];
    private known: Map<string, uint32>;

    constructor(application: owned<string>) {
        this.application = application;
        this.edges = new CargoEdges(application);
        this.pending = [];
        this.lookup = new Map<string, uint32>();
        this.queue = [];
        this.known = new Map<string, uint32>();
    }

    private origin(folder: string, module: string): string {
        return module === "tsonic_runtime" || module.startsWith("tsonic_runtime::") ? this.application : folder;
    }

    private index(folder: string, module: string): uint32 | null {
        return this.lookup.get(this.origin(folder, module) + "\u0000" + module);
    }

    ask(this: mut<Sources>, folder: string, module: string, name: string): void {
        const origin = this.origin(folder, module);
        const key = origin + "\u0000" + module;
        const known = this.lookup.get(key);
        if (known !== null) {
            return this.include(known, name);
        }
        const index = this.queue.len();
        this.lookup.set(key, index);
        this.queue.push(new Request(origin, module));
        this.include(index, name);
    }

    private include(this: mut<Sources>, index: uint32, name: string): void {
        if (this.queue[index].all) {
            return;
        }
        if (name.isEmpty()) {
            this.queue[index].all = true;
        } else {
            for (const previous of this.queue[index].names) {
                if (previous === name) {
                    return;
                }
            }
            this.queue[index].names.push(name);
        }
        if (!this.queue[index].queued) {
            this.pending.push(index);
            this.queue[index].queued = true;
        }
    }

    private file(
        this: mut<Sources>,
        reader: mut<Reader>,
        folder: string,
        lib: owned<Library>,
        answer: mut<Answer>,
    ): boolean {
        if (lib.error.isEmpty()) {
            reader.remember(lib);
            reader.register(folder, lib);
        }
        if (!lib.error.isEmpty()) {
            answer.refuse(lib.code, lib.error);
            return false;
        }
        this.lookup.set(folder + "\u0000" + lib.module, this.queue.len());
        let request = new Request(folder, lib.module);
        request.all = true;
        request.library = move(lib);
        this.queue.push(move(request));
        return true;
    }

    private references(this: mut<Sources>, folder: string, first: uint32): void {
        let dependencies: { module: string; name: string }[] = [];
        for (let i = first; i < this.queue.len(); i += 1) {
            const lib: borrow<Library | null> = this.queue[i].library;
            if (lib === null) {
                continue;
            }
            for (const row of lib.references) {
                const path = row.module;
                if (path !== null) {
                    dependencies.push({ module: path, name: row.name });
                }
            }
            for (const row of lib.forwards) {
                dependencies.push({ module: row.module, name: row.target });
            }
        }
        for (const row of dependencies) {
            this.ask(folder, row.module, row.name);
        }
    }

    files(this: mut<Sources>, reader: mut<Reader>, question: Question, answer: mut<Answer>): boolean {
        const first = this.queue.len();
        let modules: string[] = [];
        let selected = new Map<string, string>();
        for (const use of question.uses) {
            const file = use.source;
            if (file === null || selected.containsKey(file)) {
                continue;
            }
            const reason = reader.tools.missing(question.folder, true);
            if (reason !== null) {
                answer.refuse("RUST_VERSION", reason);
                return false;
            }
            reader.files.insert(file);
            if (use.instance === "project" && !question.library) {
                const name = `ts0_native${modules.len()}`;
                selected.set(file, "crate::" + name);
                modules.push(name);
                modules.push(file);
            } else {
                const result = dependency(question.folder, use.folder);
                if (!result[0].isEmpty()) {
                    answer.refuse("RUST_LINK", result[0]);
                    return false;
                }
                const alias: borrow<string> = result[1];
                const path = realpathSync(file);
                let lib = installedSource(question.folder, alias, path, reader);
                selected.set(file, lib.module);
                if (!this.file(reader, question.folder, move(lib), answer)) {
                    return false;
                }
            }
        }
        if (modules.len() !== 0) {
            let libs = applicationModules(question.folder, modules, reader);
            while (libs.len() !== 0) {
                if (!this.file(reader, question.folder, libs.remove(libs.len() - 1), answer)) {
                    return false;
                }
            }
            reader.sources = move(modules);
        }
        this.references(question.folder, first);
        for (const use of question.uses) {
            const file = use.source;
            if (file === null) {
                continue;
            }
            const key = question.folder + "\u0000" + selected[file];
            const at = this.lookup[key];
            this.lookup.set(use.folder + "\u0000" + use.specifier, at);
        }
        return true;
    }

    // The request now belongs to the canonical module. Finish borrowing
    // the lookup table before widening its selection.
    private redirect(this: mut<Sources>, from: uint32, to: uint32): void {
        const key = this.queue[from].folder + "\u0000" + this.queue[from].module;
        this.lookup.set(key, to);
        if (this.queue[from].all) {
            return this.include(to, "");
        }
        const names = takeNames(this.queue[from].names, []);
        for (const name of names) {
            this.include(to, name);
        }
    }

    private load(this: mut<Sources>, reader: mut<Reader>, index: uint32): Library {
        const folder: borrow<string> = this.queue[index].folder;
        const module: borrow<string> = this.queue[index].module;
        const all = this.queue[index].all;
        if (folder === this.application || standard(module.split("::")[0])) {
            return all ? reader.read(folder, module) : reader.select(folder, module, this.queue[index].names);
        }
        const request = this.edges.resolve(folder, module);
        if (!request.error.isEmpty()) {
            let lib = new Library(module);
            lib.code = "RUST_LINK";
            lib.error = request.error;
            return move(lib);
        }
        const empty: string[] = [];
        const names: borrow<string[]> = all ? empty : this.queue[index].names;
        let lib = reader.selectFrom(request.folder, request.module, names, request.producer);
        if (!request.missing.isEmpty()) {
            reader.requireEdge(lib, request.missing);
        }
        return move(lib);
    }

    read(this: mut<Sources>, reader: mut<Reader>, answer: mut<Answer>): boolean {
        for (let step: uint32 = 0; step < this.pending.len(); step += 1) {
            const i = this.pending[step];
            this.queue[i].queued = false;
            const folder: borrow<string> = this.queue[i].folder;
            let lib = this.load(reader, i);
            if (!lib.error.isEmpty()) {
                answer.refuse(lib.code, lib.error);
                return false;
            }
            const key = lib.instance + "\u0000" + lib.module;
            const known = this.known.get(key);
            if (known !== null && known !== i) {
                this.redirect(i, known);
                continue;
            }
            if (known === null) {
                this.known.set(key, i);
            }
            for (const row of lib.references) {
                const path = row.module;
                if (path !== null) {
                    this.ask(folder, path, row.name);
                }
            }
            for (const row of lib.forwards) {
                this.ask(folder, row.module, row.target);
            }
            this.queue[i].library = move(lib);
        }
        this.pending = [];
        return true;
    }

    forwarded(folder: string, module: string, name: string): string | null {
        let at = this.index(folder, module);
        let wanted = name;
        for (let i: uint32 = 0; i < this.queue.len() && at !== null; i += 1) {
            const request: borrow<Request> = this.queue[at];
            const lib: borrow<Library | null> = request.library;
            if (lib === null) {
                return null;
            }
            for (const item of lib.items) {
                if (item.owner.isEmpty() && item.name === wanted) {
                    return item.id;
                }
            }
            for (const row of lib.references) {
                if (row.exported && row.name === wanted) {
                    return row.id;
                }
            }
            at = null;
            for (const row of lib.forwards) {
                if (!row.exported || row.name !== wanted) {
                    continue;
                }
                at = this.index(request.folder, row.module);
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
        for (const request of this.queue) {
            const lib: borrow<Library | null> = request.library;
            if (lib === null) {
                continue;
            }
            for (const gap of lib.omissions) {
                unavailable.set(gap.id, gap.reason);
                work.push(gap.id);
            }
            for (const item of lib.items) {
                if (!item.reason.isEmpty()) {
                    unavailable.set(item.id, item.reason);
                    work.push(item.id);
                }
                for (const path of item.dependencies) {
                    const id = lib.standards.get(path) ?? lib.instance + "::" + path;
                    if (!users.containsKey(id)) {
                        users.set(id, []);
                    }
                    users[id].push(item.id);
                }
            }
        }
        for (let i: uint32 = 0; i < work.len(); i += 1) {
            const key: borrow<string> = work[i];
            if (!users.containsKey(key)) {
                continue;
            }
            for (const id of users[key]) {
                if (unavailable.containsKey(id)) {
                    continue;
                }
                unavailable.set(id, unavailable[key]);
                work.push(id);
            }
        }
        return move(unavailable);
    }

    private bindForward(request: Request, row: Forward, id: string, reader: mut<Reader>, answer: mut<Answer>): boolean {
        const source: borrow<Library | null> = request.library;
        const at = this.index(request.folder, row.module);
        if (source === null || !source.nativeFile || at === null) {
            return false;
        }
        const home: borrow<Library | null> = this.queue[at].library;
        if (home === null) {
            return false;
        }
        const alias = source.instance + "::" + row.exposed;
        for (const item of home.items) {
            const shape = item.binding;
            if (item.id !== id || shape === null || shape.form !== "class") {
                continue;
            }
            const owner = new Binding(alias, null, row.name, "class", 0);
            if (!reader.forwardBinding(owner.id, item.id)) {
                return false;
            }
            answer.binding(owner.id, null, owner.name, owner.form, owner.arity);
            for (const method of home.items) {
                const candidate = method.binding;
                if (method.owner !== id || candidate === null || !method.reason.isEmpty()) {
                    continue;
                }
                const key = alias + "::" + method.path;
                const member = new Binding(key, row.name, candidate.name, candidate.form, candidate.arity);
                if (reader.forwardBinding(member.id, method.id)) {
                    answer.binding(member.id, member.owner, member.name, member.form, member.arity);
                }
            }
            return true;
        }
        return false;
    }

    write(question: Question, reader: mut<Reader>, answer: mut<Answer>): void {
        const omissions = this.omitted();
        for (const request of this.queue) {
            const lib: borrow<Library | null> = request.library;
            if (lib === null) {
                continue;
            }
            answer.module(lib.instance, lib.module, lib.module, lib.content);
            for (const item of lib.items) {
                if (!item.pointer || omissions.containsKey(item.id) || omissions.containsKey(item.owner)) {
                    continue;
                }
                const pointer = question.sourceType("address");
                answer.referSource("Pointer", pointer.instance, pointer.module, pointer.exported);
                break;
            }
            for (const item of lib.items) {
                const shape = item.binding;
                if (lib.nativeFile && shape !== null) {
                    answer.binding(shape.id, shape.owner, shape.name, shape.form, shape.arity);
                }
                if (!item.owner.isEmpty() && omissions.containsKey(item.owner)) {
                    continue;
                }
                const issue = omissions.get(item.id);
                if (issue === null) {
                    declare(answer, item);
                } else {
                    omit(answer, item, issue);
                }
            }
            for (const omitted of lib.omissions) {
                if (!omitted.owner.isEmpty() && omissions.containsKey(omitted.owner)) {
                    continue;
                }
                omit(answer, omitted, omitted.reason);
            }
            for (const row of lib.references) {
                if (!omissions.containsKey(row.id)) {
                    reference(answer, row.name, row.id, row.exported);
                }
            }
            for (const row of lib.forwards) {
                const id = this.forwarded(request.folder, row.module, row.target);
                if (id === null) {
                    return answer.refuse("RUST_LINK", "Unresolved crate export " + row.module + "::" + row.target);
                }
                if (omissions.containsKey(id)) {
                    continue;
                }
                // An ordinary export shadows a file binding during name resolution.
                if (row.exported && !this.bindForward(request, row, id, reader, answer)) {
                    answer.pass(row.name, id);
                }
                if (row.local) {
                    answer.refer(row.name, id);
                }
            }
        }
        for (let i: uint32 = 0; i < question.uses.len(); i += 1) {
            const use: borrow<Use> = question.uses[i];
            const index = this.index(use.folder, use.specifier);
            if (index !== null) {
                const lib: borrow<Library | null> = this.queue[index].library;
                if (lib !== null) {
                    answer.found(i, lib.instance, lib.module);
                    continue;
                }
            }
            answer.missing(i, "No Rust file for module " + use.specifier);
        }
    }
}

function ask(sources: mut<Sources>, question: Question, standards: boolean): void {
    for (const use of question.uses) {
        if (use.source !== null || standard(use.specifier.split("::")[0]) !== standards) {
            continue;
        }
        // A package prefix can reach us when shared did not find the module.
        if (use.specifier.replaceAll("::", "").contains(":")) {
            continue;
        }
        if (use.names.len() === 0) {
            sources.ask(use.folder, use.specifier, "");
        }
        for (const name of use.names) {
            sources.ask(use.folder, use.specifier, name);
        }
    }
}

export function describe(reader: mut<Reader>, question: Question, answer: mut<Answer>): void {
    if (question.library && question.uses.len() === 0) {
        return;
    }
    const reason = mismatch(question.folder, addition("@tsonic/rust", "runtime", question.folder), reader.files);
    if (reason !== null) {
        return answer.refuse("RUST_VERSION", reason + "\n" + handbook);
    }
    reader.partial = true;
    for (const name of question.members) {
        reader.members.insert(name);
    }
    let sources = new Sources(question.folder);
    // Signatures in other crates can use private imports of the selected
    // standard declarations. Resolve those identities before reading the users.
    ask(sources, question, true);
    if (!sources.read(reader, answer)) {
        return;
    }
    ask(sources, question, false);
    if (!sources.read(reader, answer) || !sources.files(reader, question, answer)) {
        return;
    }
    if (sources.read(reader, answer)) {
        sources.write(question, reader, answer);
    }
}
