import { copyFile, mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { compileClient } from "@tsonic/host/build";
import { target as backend } from "../../scripts/target.mjs";

let client, loading;

// Compiles the client once for a test process. A call that comes while this runs waits for it.
export async function load() {
    loading ??= compileClient("test/project/client.ts", { contracts: backend.contracts, roots: ["src/index.ts"] });
    return client = await loading;
}

// One body while it is written. `start` numbers the operations in the source: 1, 2, 3 and so on after the declaration.
class Code {
    constructor(project, module, start) { Object.assign(this, { project, module, start, draft: client.createDraft() }); }

    node() { return client.site(this.project.rows, this.module, this.start += 1); }
    call(instance, ...constants) { this.take(constants); client.callsInstance(this.draft, this.node(), instance); }
    external(external, ...constants) { this.take(constants); client.callsExternal(this.draft, this.node(), external); }
    // Creates or locks a mutex with a value of this type.
    lock(payload, creates = false) {
        const type = this.project.mutex(payload), from = this.local(creates ? payload : type);
        client.locks(this.draft, this.node(), creates, type, from);
    }
    // An operation that can fail.
    double(slot) { client.doubles(this.draft, this.node(), slot, this.project.number); }
    take(constants) { for (const constant of constants) client.takeConstant(this.draft, constant); }
    input(type, change = false) { return client.input(this.draft, type, change); }
    output(type, change = false) { return client.output(this.draft, type, change); }
    local(type) { return client.local(this.draft, type); }
    replace(slot, type) { client.replaces(this.draft, this.node(), slot, type, client.temporary(this.draft, type)); }
    read(constant, type) { client.reads(this.draft, this.node(), client.temporary(this.draft, type), constant, type); }
    close(closure, slot) { client.closes(this.draft, this.node(), client.temporary(this.draft, this.project.arrow), closure, slot); }
    show(delivery, value, seen) { client.shows(this.draft, this.node(), client.temporary(this.draft, seen), delivery, value); }
    release(slot, type, plain = false) { client.releases(this.draft, slot, type, plain); }
}

export class Project {
    constructor() {
        this.rows = client.createProject();
        // For each selection what it does to the options, which know the thread first.
        this.choices = [];
        this.number = client.number(this.rows);
        this.none = client.none(this.rows);
        this.arrow = client.arrow(this.rows);
        this.next = 0;
    }

    module(name) { return client.module(this.rows, name); }
    // A function that takes a value of each type and does nothing.
    taking(module, name, ...types) { return this.function(module, name, code => { for (const type of types) code.input(type); }); }
    // `write` fills the body and returns the slot of the result, if there is one. Functions start at 100, 200 and so on.
    function(module, name, write = () => {}, task = false) {
        const start = this.next += 100, code = new Code(this, module, start);
        const node = client.site(this.rows, module, start), result = write(code) ?? -1;
        return client.instance(this.rows, code.draft, client.define(module, name, node), result + 1, task);
    }
    // An arrow that captures a value of this type.
    closure(module, type, write = () => {}) {
        const code = new Code(this, module, this.next += 100);
        client.captures(code.draft, type);
        write(code);
        return client.closure(this.rows, code.draft, client.site(this.rows, module, code.start));
    }
    external(module, name, { id = name, start = 0, change = false } = {}) {
        const node = client.site(this.rows, module, start);
        return client.external(this.rows, client.define(module, name, node), id, change);
    }
    constant(module, name, type, value) {
        const definition = client.define(module, name, client.site(this.rows, module, 0));
        return client.moduleConstant(this.rows, definition, type, value);
    }
    whole(value) { return client.whole(this.rows, value); }
    functionValue(instance) { return client.functionValue(this.rows, this.arrow, instance); }
    externalValue(external) { return client.externalValue(this.rows, this.arrow, external); }
    // An object of a class with one field.
    aggregate(type, part) {
        client.part(this.rows, part);
        return client.aggregate(this.rows, type);
    }
    filled(type, position, value) { return client.filledWith(this.rows, type, position, value); }
    optional(type) { return client.optional(this.rows, type); }
    row(element, length) { return client.row(this.rows, element, length); }
    get words() { return client.words(this.rows); }
    mutex(type) { return client.mutexOf(this.rows, type); }
    shared(type) { return client.counted(this.rows, type); }
    numbers(length) { return this.row(client.large(this.rows), length); }
    holder(type, change = false) { return client.holder(this.rows, type, change); }
    leaveTypes() { client.leavesTypes(this.rows); }
    endless() { return client.endless(this.rows); }
    // A class that releases with a hook.
    owner(name) { return client.owner(this.rows, name); }
    hook(type, instance) { client.hook(this.rows, type, instance); }
    owns(type) { return client.owns(this.rows, type); }
    face() { return client.face(this.rows); }
    shown(concrete, seen, instance) { return client.shown(this.rows, concrete, seen, instance); }

    entry(root, name, instance) { return client.entry(this.rows, root, name, instance); }
    main(instance) { client.starts(this.rows, instance); }

    choose(root, ...names) { for (const name of names) this.choices.push(options => client.selectName(options, root, name)); }
    chooseEntry(entry) { this.choices.push(options => client.selectEntry(options, entry)); }
    // An entry of the root, and the choice of its name.
    publish(root, name, instance) { this.entry(root, name, instance); this.choose(root, name); }
    // Each value is [conversion, number of parts].
    link(id, { form = "native", specifier = "../provider.mjs", access = "named", name = "run", values = [] } = {}) {
        this.choices.push(options => {
            client.linkFunction(options, id, form, specifier, access, name);
            for (const [conversion, parts] of values) client.linkValue(options, conversion, parts);
        });
    }
    emit(worker = false) {
        const options = client.createOptions(worker);
        for (const choose of this.choices) choose(options);
        return client.emit(this.rows, options);
    }
    modules() { return client.modulesOf(this.rows).map(row => ({ ...row })); }
    entries() { return client.entriesOf(this.rows).map(row => ({ ...row })); }
    externals() { return client.externalSites(this.rows); }

    done(worker) {
        const { project, diagnostic } = this.emit(worker);
        if (diagnostic !== null) throw new Error(diagnostic.code + " " + diagnostic.message);
        return project;
    }
    refused(worker) {
        const { project, diagnostic } = this.emit(worker);
        if (project !== null) throw new Error("The project was emitted");
        const { code, message, site } = diagnostic;
        return code + " " + message + (site === null ? "" : " at " + site.source + "@" + site.start);
    }
}

export const texts = project => Object.fromEntries(project.files.map(({ path, text }) => [path, text]));

// Writes the output as the command does, beside the providers, and returns the URL of a file of the output.
export async function store(project, providers = {}) {
    await mkdir(resolve(".temp"), { recursive: true });
    const parent = await mkdtemp(resolve(".temp/project-")), out = join(parent, "out");
    await mkdir(join(out, "runtime"), { recursive: true });
    for (const [name, text] of Object.entries(providers)) await writeFile(join(parent, name), text);
    for (const { path, text } of project.files) await writeFile(join(out, path), text);
    for (const name of project.runtime) await copyFile(resolve("dist/runtime", name), join(out, "runtime", name));
    return name => pathToFileURL(join(out, name)).href;
}
