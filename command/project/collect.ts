// Makes a project from the roots and from everything that they import, in rounds of questions and answers.
import { activeModules, addForm, addModule, addProvider, addRoot, answerMissing, answerSeveral, answerUnknown, createProject, limitAnalysis, limitEvaluation, limitSource,
    beginAutoImports, mapModule, nameModule, nativeEnding, restrictModule, shareModule, spelledMembers, useAmbient, wantedModules } from "@index";
import { List, rowAt, rowCount } from "@platform/list";
import type { SourceProject } from "@project/project";
import { BrokerNames, ExecutorNames } from "@public/program";
import type { WantedRow } from "@public/wanted";
import { realpathSync } from "node:fs";
import { join, relative } from "node:path";
import { Findings } from "../output/finding";
import { Located, Package, locate, withoutEnding } from "../package/files";
import { Libraries, Meaning, Meant, NoMeaning } from "../package/libraries";
import { jsonOf, ObjectValue } from "../package/metadata";
import { installedAt } from "../package/npm";
import { Sources, isFile, mostBytes, shown } from "../package/sources";
import { between, forward, staysInside } from "../settings/paths";
import { Settings, settingsName } from "../settings/package";
import { Span } from "../settings/value";
import type { Target } from "../target";
import { Answer, Reply } from "./answer";
import type { Provider } from "./plan";
import { Question, Use } from "./question";
import { Ruled, RulesFile, stateRules } from "./rules";

const mostModules: uint32 = 4096;

export class Collecting {
    project: SourceProject;
    libraries: Libraries;
    findings: Findings;
    rulesFiles: RulesFile[];
    private sources: Sources;
    // The modules that the project has, and the packages with their ambient modules.
    private added: Set<string>;
    private opened: Set<uint32>;

    constructor(application: boolean, libraries: owned<Libraries>, findings: uint32) {
        this.project = createProject(application);
        this.libraries = move(libraries);
        this.findings = new Findings();
        this.rulesFiles = [];
        this.sources = new Sources();
        this.added = new Set<string>();
        this.opened = new Set<uint32>();
        limitSource(this.project, mostModules, mostBytes, 4_000_000, findings);
        limitAnalysis(this.project, 512, 500_000_000, 100_000);
        limitEvaluation(this.project, 10_000_000, 256, 33_554_432);
    }

    // Adds a module of the package of the command as a root. The result is false if there is no such file.
    root<T extends Target>(this: mut<Collecting>, module: string, target: T): boolean {
        if (!this.found(0, module, target)) return false;
        addRoot(this.project, this.libraries.packages[0].instance, module);
        return true;
    }

    // This is an import by the wrapper. Never add it to the project package's mappings.
    provider<T extends Target>(this: mut<Collecting>, request: mut<Provider>, target: T): void {
        const wrapper = request.wrapper;
        const path = installedAt(wrapper, this.libraries.packages[0].folder);
        if (path === null) {
            this.findings.add(settingsName, "FILE05", `Cannot find the installed backend ${wrapper}.`);
            return;
        }
        const folder = realpathSync(path);
        if (path !== folder) this.libraries.folders.add(path);
        this.libraries.folders.add(folder);
        let runtime: string | null = null;
        if (request.runtime) {
            try {
                runtime = this.runtime(request, folder, target.name());
            } catch (error) {
                this.findings.add(settingsName, "FILE05", `Invalid runtime of ${wrapper}. ${error.message}`);
                return;
            }
            if (runtime === null) return;
        }
        const main = this.resolve(wrapper, folder, request.specifier, runtime, target);
        if (main === null) return;
        request.instance = this.libraries.packages[main.owner].instance;
        request.module = main.module;
        if (request.needsOffer) {
            const events = this.resolve(wrapper, folder, request.offerSpecifier, runtime, target);
            if (events === null) return;
            request.offerModule = events.module;
        }
        if (!request.needsBroker) return;
        const broker = this.resolve(wrapper, folder, request.brokerSpecifier, runtime, target);
        if (broker === null) return;
        request.brokerModule = broker.module;
        if (!request.needsExecutor) return;
        const loop = this.resolve(wrapper, folder, request.executorSpecifier, runtime, target);
        if (loop !== null) request.executorModule = loop.module;
    }

    private resolve<T extends Target>(this: mut<Collecting>, wrapper: string, folder: string, specifier: string,
        runtime: string | null, target: T): Meant | null {
        const meaning = this.libraries.fromFolder(folder, false, specifier, target, this.findings);
        if (!this.findings.none()) return null;
        if (meaning === null || is<NoMeaning>(meaning)) {
            const reason = meaning === null ? "No installed library covers this name." : meaning.reason;
            this.findings.add(settingsName, "FILE05", `Cannot resolve ${specifier} from ${wrapper}. ${reason}`);
            return null;
        }
        if (runtime !== null && this.libraries.packages[meaning.owner].folder !== runtime) {
            this.findings.add(settingsName, "FILE05", `The runtime of ${wrapper} does not supply ${specifier}.`);
            return null;
        }
        const instance = this.libraries.packages[meaning.owner].instance;
        const module = meaning.module;
        if (!this.added.has(`${instance} ${module}`)) {
            this.add(meaning.owner, module, meaning.file, target);
            addProvider(this.project, instance, module);
        }
        return move(meaning);
    }

    private runtime(this: mut<Collecting>, request: mut<Provider>, folder: string, target: string): string | null {
        const file = this.sources.text(join(folder, "package.json"), this.findings);
        if (file === null) return null;
        const manifest = jsonOf(file.text);
        const settings: borrow<ObjectValue | null> = manifest.object("tsonic");
        const dependencies: borrow<ObjectValue | null> = manifest.object("dependencies");
        if (manifest.text("name") !== request.wrapper || settings === null || settings.text("target") !== target
            || dependencies === null) throw new Error("Expected the installed compiler and its target.");
        const runtime: borrow<ObjectValue | null> = settings.object("runtime");
        if (runtime === null) throw new Error("Missing runtime metadata.");
        const name = runtime.text("package");
        const version = dependencies.text(name);
        const failure: borrow<ObjectValue | null> = runtime.object("failure");
        if (failure === null || name.isEmpty || version.isEmpty || name.contains("\\") || name.contains("..") || name.startsWith("/"))
            throw new Error("Expected a runtime dependency and its failure provider.");
        const module = failure.text("module");
        const factory = failure.text("factory");
        if (module.isEmpty || factory.isEmpty) throw new Error("Missing failure module or factory.");
        if (request.needsOffer) readOffer(request, runtime);
        if (request.needsBroker) readBroker(request, runtime);
        if (request.needsExecutor) readExecutor(request, runtime);
        const installed = installedAt(name, folder);
        if (installed === null) throw new Error(`Cannot find the installed runtime ${name}.`);
        const root = realpathSync(installed);
        const declaration = this.sources.text(join(root, "package.json"), this.findings);
        if (declaration === null) return null;
        const actual = jsonOf(declaration.text);
        if (actual.text("name") !== name || actual.text("version") !== version)
            throw new Error(`Expected the installed runtime ${name} at version ${version}.`);
        request.specifier = module;
        request.factory = factory;
        return root;
    }

    // A mistake in the settings of the package of the command.
    refuse(this: mut<Collecting>, at: Span, sentence: string): void {
        this.findings.at(this.libraries.packages[0].settings.file, "SET03", at, sentence);
    }

    // The files that were read: sources, rules, and the settings of each package.
    files(): string[] {
        let files: string[] = [];
        for (const path of this.sources.files) files.add(path);
        for (const row of this.libraries.packages) files.add(join(row.folder, settingsName));
        return move(files);
    }

    // The number of modules with a source.
    modules(): uint32 { return this.added.count; }

    // Answers until nothing is open.
    run<T extends Target>(this: mut<Collecting>, target: mut<T>, linux: boolean | null): void {
        nativeEnding(this.project, target.sourceEnding());
        while (this.findings.none()) {
            const wanted = wantedModules(this.project);
            if (wanted.state === "stopped") return;
            let left: uint32[] = [];
            for (let position: uint32 = 0; position < rowCount(wanted.rows); position += 1) {
                // Every row is answered before the next question.
                if (!this.answer(rowAt(wanted.rows, position), target)) left.add(position);
            }
            if (left.count < rowCount(wanted.rows)) continue;
            if (!this.findings.none()) return;
            if (linux === null) this.describe(wanted.rows, target);
            else {
                const active = activeModules(this.project, linux);
                if (active.state !== "stopped") this.describe(active.rows, target);
            }
            return;
        }
    }

    // The result is false for a name that no Tsonic library covers.
    private answer<T extends Target>(this: mut<Collecting>, row: WantedRow, target: T): boolean {
        const owner = this.libraries.position(row.instance) ?? 0;
        const path = row.path;
        if (path !== null) {
            if (!this.found(owner, path, target)) answerMissing(this.project, row.instance, path);
            return true;
        }
        if (row.specifier.startsWith("./")) return this.sourceAlias(owner, row, target);
        const meaning = this.libraries.find(owner, row.specifier, target, this.findings);
        if (meaning === null) return false;
        this.mean(row, meaning, target);
        return true;
    }

    // An explicit .js with only a Tsonic source still denotes that source (part 13 N1).
    // Defer a collision until the fixed system choice has retained the import.
    private sourceAlias<T extends Target>(this: mut<Collecting>, owner: uint32, row: WantedRow, target: T): boolean {
        const stem = between(row.specifier, "./", ".js");
        if (stem === null || isFile(join(this.libraries.packages[owner].sources(), row.specifier))) return false;
        const module = `${stem}.ts`;
        if (!this.found(owner, module, target)) return false;
        mapModule(this.project, row.instance, row.specifier, row.instance, module);
        return true;
    }

    private source(this: mut<Collecting>, owner: uint32, row: WantedRow, target: string): string | null {
        const pkg: borrow<Package> = this.libraries.packages[owner];
        const root = pkg.sources();
        const path = join(root, row.specifier);
        if (!isFile(path)) {
            answerUnknown(this.project, row.instance, row.specifier, `There is no native source file at ${shown(path)}.`);
            return null;
        }
        const real = realpathSync(path);
        if (!staysInside(forward(relative(realpathSync(root), real)))) {
            answerUnknown(this.project, row.instance, row.specifier, "The native file leaves the source folder.");
            return null;
        }
        const stem = between(row.specifier, "./", ".js");
        if (stem !== null) {
            const other = locate(pkg, `${stem}.ts`, target);
            if (other !== null) {
                answerSeveral(this.project, row.instance, row.specifier, `Both ${shown(path)} and ${shown(other.path)} exist.`);
                return null;
            }
        }
        this.sources.files.add(path);
        return real;
    }

    private mean<T extends Target>(this: mut<Collecting>, row: WantedRow, meaning: Meaning, target: T): void {
        if (is<NoMeaning>(meaning)) {
            // LINK02 or LINK07.
            if (meaning.several) answerSeveral(this.project, row.instance, row.specifier, meaning.reason);
            else answerUnknown(this.project, row.instance, row.specifier, meaning.reason);
            return;
        }
        this.add(meaning.owner, meaning.module, meaning.file, target);
        mapModule(this.project, row.instance, row.specifier, this.libraries.packages[meaning.owner].instance, meaning.module);
    }

    private found<T extends Target>(this: mut<Collecting>, owner: uint32, module: string, target: T): boolean {
        const file = locate(this.libraries.packages[owner], module, target.name());
        if (file === null) return false;
        this.add(owner, module, file, target);
        return true;
    }

    private add<T extends Target>(this: mut<Collecting>, owner: uint32, module: string, file: Located, target: T): void {
        const instance = this.libraries.packages[owner].instance;
        if (!this.added.add(`${instance} ${module}`)) return;
        this.open(owner, instance);
        const content = this.sources.bytes(file.path, this.findings);
        if (content === null) return;
        const text = string.fromBytes(content);
        addModule(this.project, instance, module, target.input(move(content)));
        nameModule(this.project, module, this.libraries.packages[owner].physical(file.path), shown(file.path));
        if (text !== null) this.rules(new Ruled(instance, module, text), file.path, owner);
        const source: borrow<Package> = this.libraries.packages[owner];
        const shared = source.library && source.settings.targets.names.count > 1 && !source.settings.uses.keeps(module);
        const form = file.form;
        if (form === null) {
            if (file.own) restrictModule(this.project, instance, module);
            else if (shared) shareModule(this.project);
            return;
        }
        const common = this.sources.bytes(form, this.findings);
        if (common === null) return;
        // No module of a package has a path like this key.
        addForm(this.project, instance, `/${module}`, target.input(move(common)));
        nameModule(this.project, module, this.libraries.packages[owner].physical(form), shown(form));
        if (shared) shareModule(this.project);
    }

    // The ambient modules of a package come with its first module.
    private open(this: mut<Collecting>, owner: uint32, instance: string): void {
        if (!this.opened.add(owner)) return;
        const settings: borrow<Settings> = this.libraries.packages[owner].settings;
        const span = settings.uses.list;
        if (span === null) return;
        beginAutoImports(this.project, instance, settings.file.path, span.start, span.end);
        for (const row of settings.uses.autoImport) useAmbient(this.project, instance, row.text, settings.file.path, row.at.start, row.at.end);
    }

    private rules(this: mut<Collecting>, ruled: owned<Ruled>, path: string, owner: uint32): void {
        const beside = `${withoutEnding(path)}.rules.json`;
        if (!isFile(beside)) return;
        const file = this.sources.text(beside, this.findings);
        if (file === null) return;
        stateRules(this.project, ruled, file, this.findings, this.libraries.packages[owner].settings.uses);
        this.rulesFiles.add(new RulesFile(move(ruled), move(file)));
    }

    // Asks the target for all names that are left. It is asked once also if there are none, because it can have to read something for `emit`.
    private describe<T extends Target>(this: mut<Collecting>, rows: List<WantedRow>, target: mut<T>): void {
        let uses: Use[] = [];
        for (let position: uint32 = 0; position < rowCount(rows); position += 1) {
            const row: borrow<WantedRow> = rowAt(rows, position);
            const owner = this.libraries.position(row.instance) ?? 0;
            const file = row.specifier.startsWith("./");
            const path = file ? this.source(owner, row, target.name()) : null;
            if (file && path === null) continue;
            uses.add(new Use(row.instance, this.libraries.packages[owner].folder, row.specifier, path, listOf(row.names)));
        }
        const members = listOf(spelledMembers(this.project));
        let libraries: string[] = [];
        for (let i: uint32 = 1; i < this.libraries.packages.count; i += 1) {
            if (this.opened.has(i)) libraries.add(this.libraries.packages[i].folder);
        }
        const root: borrow<Package> = this.libraries.packages[0];
        const question = new Question(root.folder, root.library, move(uses), move(members), move(libraries));
        const replies = asked(this.project, question, target, this.findings);
        if (!this.findings.none()) return;
        for (let position: uint32 = 0; position < question.uses.count; position += 1) {
            const use: borrow<Use> = question.uses[position];
            const reply: borrow<Reply> = replies[replyFor(replies, position)];
            const reason = reply.reason;
            if (reason === null) mapModule(this.project, use.instance, use.specifier, reply.instance, reply.module);
            else answerUnknown(this.project, use.instance, use.specifier, reason);
        }
    }
}

function asked<T extends Target>(project: mut<SourceProject>, question: Question, target: mut<T>, findings: mut<Findings>): Reply[] {
    let answer = new Answer(project, findings);
    target.describe(question, answer);
    return answer.taken();
}

// The one reply for a row of the question.
function replyFor(replies: Reply[], row: uint32): uint32 {
    let found: uint32 | null = null;
    for (let position: uint32 = 0; position < replies.count; position += 1) {
        if (replies[position].row !== row) continue;
        if (found !== null) throw new Error(`The target answered the name ${row} twice`);
        found = position;
    }
    if (found === null) throw new Error(`The target did not answer the name ${row}`);
    return found;
}

function listOf(rows: List<string>): string[] {
    let result: string[] = [];
    for (let position: uint32 = 0; position < rowCount(rows); position += 1) result.add(rowAt(rows, position));
    return move(result);
}

function readOffer(request: mut<Provider>, runtime: ObjectValue): void {
    const events: borrow<ObjectValue | null> = runtime.object("events");
    if (events === null) throw new Error("Missing event dispatch provider.");
    request.offerSpecifier = events.text("module");
    request.eventOwner = events.text("eventOwner");
    request.offerName = events.text("offer");
    if (request.offerSpecifier.isEmpty || request.eventOwner.isEmpty || request.offerName.isEmpty)
        throw new Error("Missing event module, owner or offer entry.");
}

function readBroker(request: mut<Provider>, runtime: ObjectValue): void {
    const broker: borrow<ObjectValue | null> = runtime.object("broker");
    if (broker === null) throw new Error("Missing executor broker.");
    request.brokerSpecifier = broker.text("module");
    if (request.brokerSpecifier.isEmpty) throw new Error("Missing broker module.");
    let names = new BrokerNames();
    names.readyWhile = broker.text("readyWhile");
    names.handle = broker.text("handle");
    names.wake = broker.text("wake");
    names.wait = broker.text("wait");
    names.cancel = broker.text("cancel");
    names.shutdown = broker.text("shutdown");
    names.idle = broker.text("idle");
    request.broker = move(names);
}

function readExecutor(request: mut<Provider>, runtime: ObjectValue): void {
    const driver: borrow<ObjectValue | null> = runtime.object("executor");
    if (driver === null) throw new Error("Missing executor driver.");
    request.executorSpecifier = driver.text("module");
    if (request.executorSpecifier.isEmpty) throw new Error("Missing executor module.");
    let names = new ExecutorNames();
    names.enter = driver.text("enter");
    names.stop = driver.text("stop");
    names.port = driver.text("port");
    names.post = driver.text("post");
    names.run = driver.text("run");
    names.current = driver.text("current");
    names.subscribe = driver.text("subscribe");
    names.cancel = driver.text("cancel");
    names.microtask = driver.text("microtask");
    names.uncaught = driver.text("uncaught");
    names.worker = driver.text("worker");
    request.executor = move(names);
}
