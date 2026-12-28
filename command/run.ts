// The commands. A backend gives its target, and its `main` ends with the code that comes back.
import { checkSource, programModules } from "@index";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Check } from "@public/check";
import { type BrokerNames, type ExecutorNames, failurePlan, ModuleRow, brokerPlan, executorPlan, offerPlan } from "@public/program";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cwd, stderr, stdout } from "node:process";
import { Request, requestOf, usage } from "./arguments";
import { Created, newPackage, newTarget } from "./output/create";
import { plainName } from "./output/line";
import { FileText, Findings } from "./output/finding";
import { Output } from "./output/output";
import { checkLines, findingLines } from "./output/report";
import { prepare, writeOutput } from "./output/write";
import { Archives } from "./package/archives";
import { Package, checkInternal, modulesOf, nativePath } from "./package/files";
import { Libraries } from "./package/libraries";
import { Sources, isFile, shown } from "./package/sources";
import { Collecting } from "./project/collect";
import { Plan } from "./project/plan";
import { Fields } from "./settings/fields";
import { Settings, libraryNameIssue, noFields, readSettings, settingsName } from "./settings/package";
import { Span, TextValue, Wrong } from "./settings/value";
import type { Target } from "./target";

const done: int32 = 0;
const found: int32 = 1;
const misused: int32 = 2;
const failed: int32 = 3;

function say(line: string): void { stdout().write(`${line}\n`); }
function complain(line: string): void { stderr().write(`${line}\n`); }

function defect(message: string): int32 {
    complain("The compiler failed. This is a compiler defect. Please report it at https://github.com/tsoniclang/tsonic/issues.");
    complain(message);
    return failed;
}

function report(findings: Findings): int32 {
    let lines: string[] = [];
    for (const row of findings.rows) findingLines(lines, row);
    complain(lines.join("\n"));
    return found;
}

// Runs a command and gives the exit code.
export function run<T extends Target>(target: mut<T>, words: Slice<string>): int32 {
    const program = `tsonic-${target.name()}`;
    const request = requestOf(words);
    if (request === null) {
        complain(usage(program));
        return misused;
    }
    try {
        if (request.command === "--help") say(usage(program));
        else if (request.command === "help") setup(target);
        else if (request.command === "--version") say(target.program());
        else if (request.command === "new") return create(target, request);
        else return make(target, request);
        return done;
    } catch (error) {
        complain(error.message);
        return failed;
    }
}

function setup<T extends Target>(target: T): void {
    say("Set up the platform project yourself.");
    say(target.setup());
    say(`In tsonic.json use "targets": ["${target.name()}"]`);
    say(`https://tsonic.org/handbook/${target.handbook()}/build/`);
}

function listCreated<T extends Target>(created: Created, target: T): void {
    for (const path of created.written) say(`Wrote ${path}`);
    for (const path of created.kept) say(`Left ${path} as it is`);
    setup(target);
}

function create<T extends Target>(target: mut<T>, request: Request): int32 {
    const folder = cwd();
    if (!isFile(join(folder, settingsName))) {
        const library = request.library;
        if (library !== null) {
            const reason = plainName(library) ? libraryNameIssue(library) : "The name of a library has letters, digits and - _ . : / @.";
            if (reason !== null) {
                complain(reason);
                return misused;
            }
        }
        const created = newPackage(folder, target, library);
        if (created.written.count === 0) {
            complain(`Nothing was written, because this exists: ${created.kept.join(", ")}`);
            return misused;
        }
        listCreated(created, target);
        return done;
    }
    if (request.library !== null) {
        complain(`There is a ${settingsName} in this folder already.`);
        return misused;
    }
    let findings = new Findings();
    let own = noFields();
    const settings = settingsHere(folder, target.name(), own, findings);
    if (settings === null) return report(findings);
    listCreated(newTarget(folder, target), target);
    return done;
}

// The settings of the package of the command, which has to be made for the target.
function settingsHere(folder: string, target: string, own: mut<Fields>, findings: mut<Findings>): Settings | null {
    let sources = new Sources();
    const file = sources.text(join(folder, settingsName), findings);
    if (file === null) return null;
    const settings = readSettings(move(file), target, own, findings);
    if (settings === null) return null;
    if (settings.isFor(target)) return move(settings);
    findings.at(settings.file, "FILE01", settings.targets.at, `The package is not made for ${target}. Add it to targets.`);
    return null;
}

// `check` and `build`.
function make<T extends Target>(target: mut<T>, request: Request): int32 {
    const folder = cwd();
    if (!isFile(join(folder, settingsName))) {
        complain(`There is no ${settingsName} in this folder. The command new makes a package.`);
        return misused;
    }
    let findings = new Findings();
    let own = noFields();
    const settings = settingsHere(folder, target.name(), own, findings);
    if (settings === null) return report(findings);
    let plan = new Plan(folder, settings.layout.source, join(folder, settings.layout.output), request.test);
    target.configure(own, plan);
    const writes = settings.main !== null || plan.entries.count > 0;
    checkEntries(settings, plan, own);
    own.finish();
    if (!findings.fields(settings.file, own)) return report(findings);
    const build = request.command === "build";
    if (build && !writes) {
        complain("This package is a library. It is installed with its sources, so there is nothing to build. Use check.");
        return misused;
    }
    const application = settings.main !== null;
    let collecting = new Collecting(application, new Libraries(new Package("project", folder, false, !writes, move(settings))), request.findings);
    checkInternal(collecting.libraries.packages[0], collecting.findings);
    addRoots(collecting, plan, target);
    for (let i: uint32 = 0; i < plan.providers.count && collecting.findings.none(); i += 1) {
        collecting.provider(plan.providers[i], target);
    }
    if (collecting.findings.none()) collecting.run(target, plan.linux);
    if (!collecting.findings.none()) return report(collecting.findings);
    let check: Check;
    try {
        check = checkSource(collecting.project);
    } catch (error) {
        return defect(error.message);
    }
    if (check.program === null) {
        let lines: string[] = [];
        checkLines(lines, check, collecting, target.name());
        complain(lines.join("\n"));
        return found;
    }
    selectProviders(check.program, plan, findings);
    if (!findings.none()) return report(findings);
    for (const row of collecting.libraries.packages) {
        plan.natively(row.instance, row.folder, row.sources(), nativePath(row, "{path}", target.name(), target.ending()));
    }
    if (writes) return finish(target, check.program, plan, collecting, build);
    say(`Checked ${collecting.modules()} modules`);
    return done;
}

function selectProviders(program: Program, plan: mut<Plan>, findings: mut<Findings>): void {
    for (const provider of plan.providers) {
        const factory = provider.factory;
        if (factory === null) continue;
        const chosen = failurePlan(program, provider.instance, provider.module, factory);
        if (chosen === null || plan.failure !== null) {
            findings.add(settingsName, "FILE05", `Expected one compatible failure factory at ${provider.specifier}.${factory}.`);
            return;
        }
        plan.failure = move(chosen);
        if (provider.needsOffer) {
            const offer = offerPlan(program, provider.instance, provider.offerModule, provider.eventOwner, provider.offerName);
            if (offer === null) {
                findings.add(settingsName, "FILE05", `Expected one compatible event dispatch entry at ${provider.offerSpecifier}.${provider.offerName}.`);
                return;
            }
            plan.events = offer;
        }
        const names: borrow<BrokerNames | null> = provider.broker;
        if (names === null) continue;
        const broker = brokerPlan(program, provider.instance, provider.brokerModule, names);
        if (broker === null) {
            findings.add(settingsName, "FILE05", `Expected one compatible readiness broker at ${provider.brokerSpecifier}.`);
            return;
        }
        const driver: borrow<ExecutorNames | null> = provider.executor;
        if (driver !== null) {
            const loop = executorPlan(program, provider.instance, provider.executorModule, driver, broker);
            if (loop === null) {
                findings.add(settingsName, "FILE05", `Expected one compatible executor at ${provider.executorSpecifier}.`);
                return;
            }
            plan.executor = move(loop);
        }
        plan.broker = move(broker);
    }
}

function finish<T extends Target>(target: mut<T>, program: Program, plan: Plan, collecting: Collecting, build: boolean): int32 {
    let archives = new Archives();
    for (const row of collecting.libraries.packages) archives.register(row);
    let output = new Output(move(archives));
    for (const folder of collecting.libraries.folders) output.uses(folder);
    for (const path of collecting.files()) output.uses(path);
    target.emit(program, plan, output);
    const failure = output.failure;
    if (failure !== null) return defect(failure);
    if (output.refusals.count > 0) return report(refused(program, output));
    const place = shown(plan.output);
    const name = target.name();
    const version = build ? target.program() : null;
    includeFiles(program, plan, output);
    const wrong = prepare(plan, output, name, build);
    if (wrong !== null) {
        let findings = new Findings();
        findings.add(place, "FILE04", wrong);
        return report(findings);
    }
    if (version === null) {
        say(`Checked ${collecting.modules()} modules`);
        return done;
    }
    const left = writeOutput(plan, output, name, version);
    say(`Wrote ${place}`);
    for (const line of output.lines) say(line);
    if (left === null) return done;
    complain(left);
    return failed;
}

// Native modules can name files the target has already registered.
function includeFiles(program: Program, plan: Plan, output: mut<Output>): void {
    const modules = programModules(program);
    for (let position: uint32 = 0; position < rowCount(modules); position += 1) {
        const module: borrow<ModuleRow> = rowAt(modules, position);
        const native = plan.native(module.instance, module.module);
        if (native !== null && isFile(native)) output.uses(native);
    }
}

// The findings of a target with the paths and places of the sources.
function refused(program: Program, output: Output): Findings {
    let findings = new Findings();
    const modules = programModules(program);
    for (const row of output.refusals) {
        let path = settingsName;
        const wanted = row.module ?? "";
        for (let position: uint32 = 0; position < rowCount(modules); position += 1) {
            const module: borrow<ModuleRow> = rowAt(modules, position);
            if (module.instance === row.instance && module.module === wanted) path = module.path;
        }
        const text = path !== settingsName && isFile(path) ? string.fromBytes(readFileSync(path)) : null;
        if (text === null) findings.add(path, row.code, row.sentence);
        else {
            const other = row.related;
            const related = other === null ? null : new Span(other, other);
            findings.wrong(new FileText(path, text), new Wrong(row.code, new Span(row.start, row.start), row.sentence, related));
        }
    }
    return move(findings);
}

// The functions for callers in the language of the platform are in files of the package, and only a package without `main` has them.
function checkEntries(settings: Settings, plan: Plan, own: mut<Fields>): void {
    if (settings.main !== null) for (const entry of plan.entries) own.refuse(entry.at, "A package with main has no functions for other callers.");
    for (const at of plan.strays) own.refuse(at, "This is no file in the folder of the sources.");
}

// Adds the modules that everything else follows from.
function addRoots<T extends Target>(collecting: mut<Collecting>, plan: Plan, target: T): void {
    let modules: string[] = [];
    let places: Span[] = [];
    const settings: borrow<Settings> = collecting.libraries.packages[0].settings;
    const main: borrow<TextValue | null> = settings.main;
    if (main !== null) {
        modules.add(main.text);
        places.add(main.at);
    } else if (plan.entries.count > 0) {
        let known = new Set<string>();
        for (const entry of plan.entries) {
            if (!known.add(entry.module)) continue;
            modules.add(entry.module);
            places.add(entry.at);
        }
    } else {
        modules = modulesOf(collecting.libraries.packages[0], target.name());
        while (places.count < modules.count) places.add(settings.targets.at);
        if (modules.count === 0) collecting.findings.add(settingsName, "SET03", "There is no source in the folder of the sources.");
    }
    for (let position: uint32 = 0; position < modules.count; position += 1) {
        if (collecting.root(modules[position], target)) continue;
        collecting.refuse(places[position], `There is no file for the module ${modules[position]}.`);
    }
}
