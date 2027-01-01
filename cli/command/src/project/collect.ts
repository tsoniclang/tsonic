// Makes a project from the roots and from everything that they import, in rounds of questions and answers.
import {
    activeModules,
    addForm,
    addModule,
    addDriver,
    addRoot,
    includeModule,
    answerMissing,
    answerSeveral,
    answerUnknown,
    beginAutoImports,
    mapModule,
    nameModule,
    nativeEnding,
    useTarget,
    offerTarget,
    answerUnavailable,
    nativeSlots,
    shareModule,
    spelledMembers,
    settingsSpan,
    useAmbient,
    useSlash,
    wantedModules,
} from "@index";
import { List, rowAt, rowCount } from "@platform/list";
import type { SourceProject } from "@project/project";
import type { WantedRow } from "@public/wanted";
import { realpathSync } from "node:fs";
import { join, relative } from "node:path";
import { Findings } from "../output/finding";
import { Located, Package, locate } from "../package/files";
import { Libraries, Meaning, NoMeaning } from "../package/libraries";
import { installedAt } from "../package/npm";
import { Coverage, fileTargets, sourceProject } from "./availability";
import { isFile, shown } from "../package/sources";
import { between, forward, staysInside } from "../settings/paths";
import { Settings, Slash, settingsName } from "../settings/package";
import { Span } from "../settings/value";
import type { Target } from "../target";
import { Answer, Reply } from "./answer";
import type { Plan, WrapperImport } from "./plan";
import { Question, SourceType, Use } from "./question";

export class Collecting {
    project: SourceProject;
    libraries: Libraries;
    findings: Findings;
    private coverage: Coverage;
    omissions: Map<string, string[]>;
    // The modules that the project has, and the packages with their ambient modules.
    private added: Set<string>;
    private types: Map<string, SourceType>;

    constructor(application: boolean, libraries: owned<Libraries>, findings: uint32) {
        this.project = sourceProject(application, findings);
        this.libraries = move(libraries);
        this.findings = new Findings();
        this.coverage = new Coverage();
        this.omissions = new Map<string, string[]>();
        this.added = new Set<string>();
        this.types = new Map<string, SourceType>();
    }

    private inspect<T extends Target>(this: mut<Collecting>, owner: uint32, module: string, target: T): uint32 {
        return this.coverage.reach(owner, module, this.libraries, target, this.findings);
    }

    // Adds a module of the package of the command as a root. The result is false if there is no such file.
    root<T extends Target>(this: mut<Collecting>, module: string, target: T): boolean {
        if (this.libraries.packages[0].library) {
            const at = this.inspect(0, module, target);
            const loss = this.coverage.rows[at].missing(target.name());
            if (loss !== null) {
                const left = this.coverage.rows[at].available();
                if (left.len() === 0) {
                    this.findings.add(settingsName, "LINK09", `${loss.chain}. No target remains.`);
                } else {
                    if (!this.omissions.containsKey(loss.missing)) {
                        this.omissions.set(loss.missing, []);
                    }
                    this.omissions[loss.missing].push(loss.chain);
                }
                return true;
            }
        }
        if (!this.found(0, module, target)) {
            return false;
        }
        addRoot(this.project, this.libraries.packages[0].instance, module);
        return true;
    }

    // This is an import by the wrapper. Never add it to the project package's mappings.
    wrapperImport<T extends Target>(this: mut<Collecting>, request: WrapperImport, target: T): void {
        const wrapper = request.wrapper;
        const path = installedAt(wrapper, this.libraries.packages[0].folder);
        if (path === null) {
            this.findings.add(settingsName, "FILE05", `Cannot find the installed backend ${wrapper}.`);
            return;
        }
        const folder = realpathSync(path);
        if (path !== folder) {
            this.libraries.folders.push(path);
        }
        this.libraries.folders.push(folder);
        const specifier = request.specifier;
        const meaning = this.libraries.fromFolder(folder, false, specifier, target, this.findings);
        if (!this.findings.none()) {
            return;
        }
        if (meaning === null || is<NoMeaning>(meaning)) {
            const reason = meaning === null ? "No installed library covers this name." : meaning.reason;
            this.findings.add(settingsName, "FILE05", `Cannot resolve ${specifier} from ${wrapper}. ${reason}`);
            return;
        }
        const module: borrow<string> = meaning.module;
        this.add(meaning.owner, module, meaning.file, target);
        if (!this.findings.none()) {
            return;
        }
        const instance: borrow<string> = this.libraries.packages[meaning.owner].instance;
        if (request.driver) {
            addDriver(this.project, request.key, instance, module, request.exported);
        } else {
            if (this.types.containsKey(request.key)) {
                throw new Error(`Duplicate source type request ${request.key}`);
            }
            includeModule(this.project, instance, module);
            this.types.set(request.key, new SourceType(instance, module, request.exported));
        }
    }

    // A mistake in the settings of the package of the command.
    refuse(this: mut<Collecting>, at: Span, sentence: string): void {
        this.findings.at(this.libraries.packages[0].settings.file, "SET03", at, sentence);
    }

    // The files that were read: sources and the settings of each package.
    files(): string[] {
        let files: string[] = [];
        for (const path of this.coverage.sources.files) {
            files.push(path);
        }
        for (const row of this.libraries.packages) {
            files.push(join(row.folder, settingsName));
        }
        return move(files);
    }

    // The number of modules with a source.
    modules(): uint32 {
        return this.added.len();
    }

    // Answers until nothing is open.
    run<T extends Target>(this: mut<Collecting>, target: mut<T>, plan: Plan): void {
        const linux = plan.linux;
        nativeEnding(this.project, target.sourceEnding());
        nativeSlots(this.project, target.slots());
        let typed = false;
        while (this.findings.none()) {
            const wanted = wantedModules(this.project);
            if (wanted.state === "stopped") {
                return;
            }
            let answered = false;
            for (let position: uint32 = 0; position < rowCount(wanted.rows); position += 1) {
                // Every row is answered before the next question.
                if (this.answer(rowAt(wanted.rows, position), target)) {
                    answered = true;
                }
            }
            if (answered) {
                continue;
            }
            if (!this.findings.none()) {
                return;
            }
            // Only the description of a native module can name a source type. Its module can ask for others.
            if (!typed && rowCount(wanted.rows) !== 0) {
                typed = true;
                for (let i: uint32 = 0; i < plan.imports.len() && this.findings.none(); i += 1) {
                    if (!plan.imports[i].driver) {
                        this.wrapperImport(plan.imports[i], target);
                    }
                }
                continue;
            }
            if (linux === null) {
                this.describe(wanted.rows, target, plan.build);
            } else {
                const active = activeModules(this.project, linux);
                if (active.state !== "stopped") {
                    this.describe(active.rows, target, plan.build);
                }
            }
            return;
        }
    }

    // The result is false for a name that no Tsonic library covers.
    private answer<T extends Target>(this: mut<Collecting>, row: WantedRow, target: T): boolean {
        const owner = this.libraries.position(row.instance) ?? 0;
        const path = row.path;
        if (path !== null) {
            const file = locate(this.libraries.packages[owner], path, target.name());
            if (file === null) {
                const names = fileTargets(this.libraries.packages[owner], path);
                if (names.len() === 0) {
                    answerMissing(this.project, row.instance, path);
                } else {
                    this.unavailable(row, names, "");
                }
            } else {
                const at = this.inspect(owner, path, target);
                const loss = this.coverage.rows[at].missing(target.name());
                if (loss !== null) {
                    const names = this.coverage.rows[at].available();
                    this.unavailable(row, names, loss.chain);
                } else {
                    this.add(owner, path, file, target);
                }
            }
            return true;
        }
        if (row.specifier.startsWith("./")) {
            return this.sourceAlias(owner, row, target);
        }
        const meaning = this.libraries.find(owner, row.specifier, target, this.findings);
        if (meaning === null) {
            return false;
        }
        this.mean(owner, row, meaning, target);
        return true;
    }

    // An explicit .js with only a Tsonic source still denotes that source (part 13 N1).
    // Defer a collision until the fixed system choice has retained the import.
    private sourceAlias<T extends Target>(this: mut<Collecting>, owner: uint32, row: WantedRow, target: T): boolean {
        const stem = between(row.specifier, "./", ".js");
        if (stem === null || isFile(join(this.libraries.packages[owner].sources(), row.specifier))) {
            return false;
        }
        const module = `${stem}.ts`;
        if (!this.found(owner, module, target)) {
            return false;
        }
        const at = this.inspect(owner, module, target);
        for (const name of this.coverage.rows[at].available()) {
            offerTarget(this.project, row.instance, row.specifier, true, name);
        }
        mapModule(this.project, row.instance, row.specifier, row.instance, module);
        return true;
    }

    private source(this: mut<Collecting>, owner: uint32, row: WantedRow, target: string): string | null {
        const pkg: borrow<Package> = this.libraries.packages[owner];
        const root = pkg.sources();
        const path = join(root, row.specifier);
        if (!isFile(path)) {
            answerUnknown(
                this.project,
                row.instance,
                row.specifier,
                `There is no native source file at ${shown(path)}.`,
            );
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
                answerSeveral(
                    this.project,
                    row.instance,
                    row.specifier,
                    `Both ${shown(path)} and ${shown(other.path)} exist.`,
                );
                return null;
            }
        }
        this.coverage.sources.files.push(path);
        return real;
    }

    private unavailable(this: mut<Collecting>, row: WantedRow, names: string[], chain: string): void {
        const text = row.path ?? row.specifier;
        if (names.len() === 0) {
            this.findings.add(settingsName, "LINK09", `${chain}. No target remains.`);
            return;
        }
        let list = "";
        for (const name of names) {
            offerTarget(this.project, row.instance, text, row.path === null, name);
            list = list === "" ? name : `${list}, ${name}`;
        }
        const reason = chain === "" ? list : `${list}. ${chain}.`;
        answerUnavailable(this.project, row.instance, text, row.path === null, reason);
    }

    private mean<T extends Target>(
        this: mut<Collecting>,
        owner: uint32,
        row: WantedRow,
        meaning: Meaning,
        target: T,
    ): void {
        const offered = this.libraries.offers(owner, row.specifier);
        if (is<NoMeaning>(meaning)) {
            if (meaning.several) {
                answerSeveral(this.project, row.instance, row.specifier, meaning.reason);
            } else if (meaning.absent && offered.len() !== 0) {
                this.unavailable(row, offered, "");
            } else {
                answerUnknown(this.project, row.instance, row.specifier, meaning.reason);
            }
            return;
        }
        const at = this.inspect(meaning.owner, meaning.module, target);
        let available: string[] = [];
        for (const name of offered) {
            if (this.coverage.rows[at].missing(name) === null) {
                available.push(name);
            }
        }
        const loss = this.coverage.rows[at].missing(target.name());
        if (loss !== null) {
            this.unavailable(row, available, loss.chain);
            return;
        }
        for (const name of available) {
            offerTarget(this.project, row.instance, row.specifier, true, name);
        }
        this.add(meaning.owner, meaning.module, meaning.file, target);
        mapModule(
            this.project,
            row.instance,
            row.specifier,
            this.libraries.packages[meaning.owner].instance,
            meaning.module,
        );
    }

    private found<T extends Target>(this: mut<Collecting>, owner: uint32, module: string, target: T): boolean {
        const file = locate(this.libraries.packages[owner], module, target.name());
        if (file === null) {
            return false;
        }
        this.add(owner, module, file, target);
        return true;
    }

    private add<T extends Target>(
        this: mut<Collecting>,
        owner: uint32,
        module: string,
        file: Located,
        target: T,
    ): void {
        if (!this.added.insert(`${this.libraries.packages[owner].instance} ${module}`)) {
            return;
        }
        const at = this.inspect(owner, module, target);
        this.open(owner);
        const content = this.coverage.sources.bytes(file.path, this.findings);
        if (content === null) {
            return;
        }
        const instance: borrow<string> = this.libraries.packages[owner].instance;
        addModule(this.project, instance, module, target.input(move(content)));
        nameModule(this.project, module, this.libraries.packages[owner].physical(file.path), shown(file.path));
        const source: borrow<Package> = this.libraries.packages[owner];
        const shared = source.library && source.settings.targets.names.len() > 1 && !source.settings.uses.keeps(module);
        const form = file.form;
        const targets = this.coverage.rows[at].available();
        for (const name of targets) {
            offerTarget(this.project, instance, module, false, name);
        }
        if (file.own) {
            useTarget(this.project, instance, module, target.name());
        } else {
            for (const name of this.coverage.rows[at].body) {
                if (this.coverage.rows[at].missing(name) === null) {
                    useTarget(this.project, instance, module, name);
                }
            }
        }
        if (form === null) {
            if (!file.own && shared) {
                shareModule(this.project);
            }
            return;
        }
        // The installed library checks its own pair. The common file makes
        // this import portable, but its implementation is not a dependency.
        if (source.installed) {
            return;
        }
        const common = this.coverage.sources.bytes(form, this.findings);
        if (common === null) {
            return;
        }
        // No module of a package has a path like this key.
        const key = `/${module}`;
        addForm(this.project, instance, key, target.input(move(common)));
        nameModule(this.project, module, this.libraries.packages[owner].physical(form), shown(form));
        for (const name of targets) {
            useTarget(this.project, instance, key, name);
        }
        if (shared) {
            shareModule(this.project);
        }
    }

    // Register the package profile once, before discovery of its first module.
    private open(this: mut<Collecting>, owner: uint32): void {
        if (this.libraries.packages[owner].profileOpened) {
            return;
        }
        this.libraries.packages[owner].profileOpened = true;
        const instance: borrow<string> = this.libraries.packages[owner].instance;
        const settings: borrow<Settings> = this.libraries.packages[owner].settings;
        const span = settings.uses.profile.list;
        if (span !== null) {
            beginAutoImports(this.project, instance, settingsName, span.start, span.end);
            for (const row of settings.uses.profile.autoImport) {
                const start = row.at.start;
                const end = row.at.end;
                useAmbient(this.project, instance, row.text, settingsName, start, end);
            }
        }
        const slash: borrow<Slash | null> = settings.uses.profile.slash;
        if (slash !== null) {
            const module = slash.module.at;
            const name = slash.exported.at;
            useSlash(
                this.project,
                instance,
                slash.module.text,
                slash.exported.text,
                settingsName,
                settingsSpan(module.start, module.end),
                settingsSpan(name.start, name.end),
            );
        }
    }

    // Asks the target for all names that are left. It is asked once also if there are none, because it can have to read something for `emit`.
    private describe<T extends Target>(
        this: mut<Collecting>,
        rows: List<WantedRow>,
        target: mut<T>,
        build: boolean,
    ): void {
        let uses: Use[] = [];
        for (let position: uint32 = 0; position < rowCount(rows); position += 1) {
            const row: borrow<WantedRow> = rowAt(rows, position);
            const owner = this.libraries.position(row.instance) ?? 0;
            const file = row.specifier.startsWith("./");
            const path = file ? this.source(owner, row, target.name()) : null;
            if (file && path === null) {
                continue;
            }
            uses.push(
                new Use(row.instance, this.libraries.packages[owner].folder, row.specifier, path, listOf(row.names)),
            );
        }
        const members = listOf(spelledMembers(this.project));
        const question = new Question(this.libraries.packages, build, this.types, move(uses), move(members));
        const replies = asked(this.project, question, target, this.findings);
        if (!this.findings.none()) {
            return;
        }
        for (let position: uint32 = 0; position < question.uses.len(); position += 1) {
            const use: borrow<Use> = question.uses[position];
            const reply: borrow<Reply> = replies[replyFor(replies, position)];
            const reason = reply.reason;
            if (reason === null) {
                mapModule(this.project, use.instance, use.specifier, reply.instance, reply.module);
            } else {
                answerUnknown(this.project, use.instance, use.specifier, reason);
            }
        }
    }
}

function asked<T extends Target>(
    project: mut<SourceProject>,
    question: Question,
    target: mut<T>,
    findings: mut<Findings>,
): Reply[] {
    let answer = new Answer(project, findings);
    target.describe(question, answer);
    return answer.taken();
}

// The one reply for a row of the question.
function replyFor(replies: Reply[], row: uint32): uint32 {
    let found: uint32 | null = null;
    for (let position: uint32 = 0; position < replies.len(); position += 1) {
        if (replies[position].row !== row) {
            continue;
        }
        if (found !== null) {
            throw new Error(`The target answered the name ${row} twice`);
        }
        found = position;
    }
    if (found === null) {
        throw new Error(`The target did not answer the name ${row}`);
    }
    return found;
}

function listOf(rows: List<string>): string[] {
    let result: string[] = [];
    for (let position: uint32 = 0; position < rowCount(rows); position += 1) {
        result.push(rowAt(rows, position));
    }
    return move(result);
}
