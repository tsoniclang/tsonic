// Part 21 section 6. Start with the files that exist. Remove a target
// only on evidence of a dependency supplied for another target.
import {
    addForm,
    addModule,
    addRoot,
    createProject,
    limitAnalysis,
    limitEvaluation,
    limitSource,
    nameModule,
    nativeEnding,
    wantedModules,
} from "@index";
import { rowAt, rowCount } from "@platform/list";
import type { SourceProject } from "@project/project";
import type { WantedRow } from "@public/wanted";
import { Findings } from "../output/finding";
import { Package, locate, withoutEnding } from "../package/files";
import { Libraries, Meant, NoMeaning } from "../package/libraries";
import { Sources, mostBytes, shown, isFile } from "../package/sources";
import { between } from "../settings/paths";
import type { Target } from "../target";
import { join } from "node:path";

const mostModules: uint32 = 4096;

export function sourceProject(application: boolean, findings: uint32): SourceProject {
    let project = createProject(application);
    limitSource(project, mostModules, mostBytes, 4_000_000, findings);
    limitAnalysis(project, 512, 500_000_000, 100_000);
    limitEvaluation(project, 10_000_000, 256, 33_554_432);
    return move(project);
}

function contains(names: string[], target: string): boolean {
    for (const name of names) {
        if (name === target) {
            return true;
        }
    }
    return false;
}

export function fileTargets(pkg: Package, module: string): string[] {
    let names: string[] = [];
    for (const target of pkg.settings.targets.names) {
        if (locate(pkg, module, target) !== null) {
            names.push(target);
        }
    }
    return move(names);
}

function label(pkg: Package, module: string): string {
    const name = pkg.settings.uses.name;
    const path = withoutEnding(module);
    if (name === null) {
        return path;
    }
    if (name.endsWith(":")) {
        return name + path;
    }
    return path === "index" ? name : `${name}/${path}`;
}

type DependencyQuestion = { position: uint32; path: string; form: boolean };

export class Loss implements Copy {
    readonly missing: string;
    readonly chain: string;
    constructor(missing: owned<string>, chain: owned<string>) {
        this.missing = missing;
        this.chain = chain;
    }
}

class Importer implements Copy {
    readonly position: uint32;
    readonly target: string;
    constructor(position: uint32, target: owned<string>) {
        this.position = position;
        this.target = target;
    }
}

// An edge points back to the importer. Every removal reaches that importer once.
export class Availability {
    readonly owner: uint32;
    readonly module: string;
    readonly name: string;
    readonly initial: string[];
    readonly body: string[];
    importers: Importer[];
    losses: Map<string, Loss>;
    broken: boolean;

    constructor(owner: uint32, module: owned<string>, pkg: Package, selected: string) {
        this.owner = owner;
        this.module = module;
        this.name = label(pkg, module);
        this.initial = fileTargets(pkg, module);
        let body: string[] = [];
        const active = locate(pkg, module, selected);
        if (active !== null) {
            for (const target of this.initial) {
                const file = locate(pkg, module, target);
                if (file !== null && file.path === active.path) {
                    body.push(target);
                }
            }
        }
        this.body = move(body);
        this.importers = [];
        this.losses = new Map<string, Loss>();
        this.broken = false;
    }

    available(): string[] {
        let names: string[] = [];
        for (const name of this.initial) {
            if (!this.losses.containsKey(name)) {
                names.push(name);
            }
        }
        return move(names);
    }

    missing(target: string): Loss | null {
        return this.broken ? null : this.losses.get(target);
    }
}

// File contents and dependency questions are shared across roots. A cycle
// with no missing edge retains its complete set.
export class Coverage {
    sources: Sources;
    rows: Availability[];
    private positions: Map<string, uint32>;
    private pending: uint32[];

    constructor() {
        this.sources = new Sources();
        this.rows = [];
        this.positions = new Map<string, uint32>();
        this.pending = [];
    }

    private insert(this: mut<Coverage>, owner: uint32, module: string, pkg: Package, selected: string): uint32 {
        const key = `${owner} ${module}`;
        const prior = this.positions.get(key);
        if (prior !== null) {
            return prior;
        }
        const position = this.rows.len();
        this.positions.set(key, position);
        this.rows.push(new Availability(owner, module, pkg, selected));
        return position;
    }

    // Expand only the selected source. Other implementations belong to
    // the checks of their own targets.
    reach<T extends Target>(
        this: mut<Coverage>,
        owner: uint32,
        module: string,
        libraries: mut<Libraries>,
        target: T,
        findings: mut<Findings>,
    ): uint32 {
        const first = this.rows.len();
        const root = this.insert(owner, module, libraries.packages[owner], target.name());
        for (let i = first; i < this.rows.len() && findings.none(); i += 1) {
            if (this.rows.len() > mostModules) {
                findings.add("tsonic.json", "FILE03", "The source module limit is exceeded.");
                break;
            }
            this.expand(i, libraries, target, findings);
        }
        this.propagate();
        return root;
    }

    private expand<T extends Target>(
        this: mut<Coverage>,
        position: uint32,
        libraries: mut<Libraries>,
        target: T,
        findings: mut<Findings>,
    ): void {
        const owner = this.rows[position].owner;
        const module: borrow<string> = this.rows[position].module;
        const pkg: borrow<Package> = libraries.packages[owner];
        if (!pkg.library || pkg.settings.targets.names.len() === 1) {
            return;
        }
        const file = locate(pkg, module, target.name());
        if (file === null) {
            return;
        }
        // A question has one site per address. Ask separately when a dependency
        // occurs in both the selected body and the common contract.
        const form = file.form;
        if (form !== null && !pkg.installed) {
            this.questions({ position, path: form, form: true }, libraries, target, findings);
        }
        this.questions({ position, path: file.path, form: false }, libraries, target, findings);
    }

    private questions<T extends Target>(
        this: mut<Coverage>,
        question: DependencyQuestion,
        libraries: mut<Libraries>,
        target: T,
        findings: mut<Findings>,
    ): void {
        const { position, path, form } = question;
        const owner = this.rows[position].owner;
        const module: borrow<string> = this.rows[position].module;
        const pkg: borrow<Package> = libraries.packages[owner];
        const content = this.sources.preview(path, findings);
        if (content === null) {
            return;
        }
        // Ask the ordinary frontend for this file's direct paths and names,
        // including re-exports. Do not interpret source text in the command.
        let project = sourceProject(false, 1);
        nativeEnding(project, target.sourceEnding());
        if (form) {
            // A form is reached through its module. Leave the body empty in
            // this query so that only the public dependencies contribute.
            addModule(project, pkg.instance, module, target.input([]));
            addForm(project, pkg.instance, `/${module}`, target.input(move(content)));
        } else {
            addModule(project, pkg.instance, module, target.input(move(content)));
        }
        nameModule(project, module, pkg.physical(path), shown(path));
        addRoot(project, pkg.instance, module);
        const wanted = wantedModules(project);
        if (wanted.state === "stopped") {
            this.breakAt(position);
            return;
        }
        for (let i: uint32 = 0; i < rowCount(wanted.rows); i += 1) {
            this.follow(question, rowAt(wanted.rows, i), libraries, target, findings);
        }
    }

    private follow<T extends Target>(
        this: mut<Coverage>,
        question: DependencyQuestion,
        row: WantedRow,
        libraries: mut<Libraries>,
        target: T,
        findings: mut<Findings>,
    ): void {
        const { position, form } = question;
        const owner = this.rows[position].owner;
        let path = row.path;
        if (path === null && row.specifier.startsWith("./")) {
            const stem = between(row.specifier, "./", ".js");
            if (stem === null || isFile(join(libraries.packages[owner].sources(), row.specifier))) {
                return;
            }
            path = stem + ".ts";
            if (locate(libraries.packages[owner], path, target.name()) === null) {
                return;
            }
        }
        if (path !== null) {
            const targets = fileTargets(libraries.packages[owner], path);
            const destination = contains(targets, target.name())
                ? this.insert(owner, path, libraries.packages[owner], target.name())
                : null;
            this.edge(position, form, row.specifier, targets, destination);
            return;
        }
        const meaning = libraries.find(owner, row.specifier, target, findings);
        // A foreign name is a question for the target, not evidence of a missing source.
        if (meaning === null) {
            return;
        }
        if (is<NoMeaning>(meaning) && !meaning.absent) {
            this.breakAt(position);
            return;
        }
        const targets = libraries.offers(owner, row.specifier);
        const destination = is<Meant>(meaning)
            ? this.insert(meaning.owner, meaning.module, libraries.packages[meaning.owner], target.name())
            : null;
        this.edge(position, form, row.specifier, targets, destination);
    }

    private edge(
        this: mut<Coverage>,
        from: uint32,
        form: boolean,
        text: string,
        targets: string[],
        to: uint32 | null,
    ): void {
        let known = false;
        for (const name of this.rows[from].initial) {
            if (contains(targets, name)) {
                known = true;
            }
        }
        if (!known) {
            this.breakAt(from);
            return;
        }
        const count = form ? this.rows[from].initial.len() : this.rows[from].body.len();
        for (let i: uint32 = 0; i < count; i += 1) {
            const name: borrow<string> = form ? this.rows[from].initial[i] : this.rows[from].body[i];
            if (!contains(targets, name)) {
                this.lose(from, name, new Loss(text, text));
            } else if (to !== null && contains(this.rows[to].initial, name)) {
                this.rows[to].importers.push(new Importer(from, name));
                if (this.rows[to].broken) {
                    this.breakAt(from);
                }
                const loss = this.rows[to].losses.get(name);
                if (loss !== null) {
                    this.lose(from, name, loss);
                }
            }
        }
    }

    // A real error has priority over exclusion. Keep its path in the check.
    private breakAt(this: mut<Coverage>, position: uint32): void {
        if (!this.rows[position].broken) {
            this.rows[position].broken = true;
            this.pending.push(position);
        }
    }

    private lose(this: mut<Coverage>, position: uint32, target: string, dependency: Loss): void {
        if (this.rows[position].losses.containsKey(target)) {
            return;
        }
        const chain = `${this.rows[position].name} needs ${dependency.chain}`;
        this.rows[position].losses.set(target, new Loss(dependency.missing, chain));
        this.pending.push(position);
    }

    private propagate(this: mut<Coverage>): void {
        while (true) {
            const position = this.pending.pop();
            if (position === null) {
                return;
            }
            for (let i: uint32 = 0; i < this.rows[position].importers.len(); i += 1) {
                const importer = this.rows[position].importers[i];
                if (this.rows[position].broken) {
                    this.breakAt(importer.position);
                }
                const loss = this.rows[position].losses.get(importer.target);
                if (loss !== null) {
                    this.lose(importer.position, importer.target, loss);
                }
            }
        }
    }
}
