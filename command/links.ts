import { packageFolder, Requests } from "./requests";
import { attrCname } from "@program/rows/attributes";
import type { ClassLayout } from "@core/storage/layout";
import { dependency, feature } from "../libraries/tool";
import { Output } from "@command/output/output";
import { quoted } from "@command/output/json";
import { Plan } from "@command/project/plan";
import { forward } from "@command/settings/paths";
import { rowAt, rowCount } from "@platform/list";
import { ExternalId } from "@core/storage/key";
import { External } from "@program/rows/boundary";
import { Program } from "@program/rows/program";
import { Refusal, siteOf, SourceSite } from "@program/targets/refusal";
import { textOfType } from "@program/types/type-text";
import type { TypeId } from "@types/rows/type-rows";
import { kindBoolean, kindCallable, kindTask } from "@types/domains/domains";
import { existsSync } from "node:fs";
import { join, relative } from "node:path";
import { Reader, applicationModules, installedModules } from "../libraries/describe";
import { Library, Link } from "../libraries/links";
import { closeLink, closeMember, compareAt, compareClass, CallbackShape, Declaration, Match } from "../libraries/native";
import { optionalPayload } from "@program/types/type-contents";
import { ExternalType } from "../src/selection/native";
import { OutputStructs } from "../src/selection/structs";
import { internalCode } from "../src/selection/diagnostic";
import { Selected, selectExports } from "../src/selection/exports";
import { RustOptions } from "../src/selection/options";
import { linkApplication, linkClass, linkField, linkTrait, linkCloneOn, linkMarker, linkLoop, linkActual, linkBound, linkValue, linkNeeds } from "../src/index";

export function reportEmission(output: mut<Output>, reason: Refusal): void {
    const site = reason.site;
    if (reason.code === internalCode) {
        if (site === null) output.fail(reason.message);
        else output.fail(`${reason.message} at ${site.instance}/${site.source} (offset ${site.start})`);
    } else if (site === null) output.refuse(reason.code, reason.message);
    else output.refuseAt(site.instance, site.source, site.start, reason.code, reason.message);
}

function moduleName(source: string): string {
    const end = source.findLast(".ts") ?? source.end;
    let result = "";
    for (const c of source.slice(source.start, end)) {
        if ((c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122)) result += string.fromCode(c) ?? "";
        else result += "_";
    }
    return result;
}

// The published signature has positions. Use the same names for inputs and
// their origins so compare can substitute the Rust parameter names.
function inputName(receiver: boolean, position: uint32): string {
    return receiver && position === 0 ? "this" : `arg${position}`;
}

function callbackShape(program: Program, type: TypeId, index: uint32, ownedInput: boolean, during: boolean): CallbackShape {
    let shape = new CallbackShape(index, textOfType(program, program.types.resultType(type)), ownedInput, during);
    for (let i: uint32 = 0; i < program.types.parameterCount(type); i += 1) {
        const access = program.types.parameterAccess(type, i);
        const text = textOfType(program, program.types.parameterType(type, i));
        if (access.mutable()) shape.inputs.add("mut<" + text + ">");
        else if (access.owned()) shape.inputs.add("owned<" + text + ">");
        else shape.inputs.add(text);
    }
    return move(shape);
}

// Rust takes scalar values and their nullable forms by value in either mode.
function scalarValue(program: Program, type: TypeId): boolean {
    const arm = optionalPayload(program, type);
    const kind = program.types.kind(arm === null ? type : arm);
    return kind.numeric() || kind.same(kindBoolean);
}

function duringOnly(row: External, index: uint32): boolean {
    const rule = row.rules.input(index);
    return rule.calls.stated && !rule.calls.later && !rule.retained;
}

function declaration(program: Program, row: External, module: string): Declaration {
    const signature = row.signature;
    const declaring = row.declaringClass;
    const prefix = declaring === null ? "" : program.name(declaring) + "::";
    const name = row.constructs() ? "new" : row.name;
    const path = module + "::" + prefix + (row.overload === 0 ? name : `${name}_${row.overload}`);
    let result = textOfType(program, signature.result);
    const origins = program.types.binding(signature.origins);
    if (!signature.content.owned() || origins.count() !== 0) {
        let names: string[] = [];
        const offset: uint32 = signature.receiver ? 1 : 0;
        for (let i: uint32 = 0; i < origins.count(); i += 1) {
            const provider = origins.at(i);
            const parameter = provider.parameter;
            names.add(inputName(signature.receiver, parameter === null ? 0 : parameter + offset));
        }
        const head = signature.content.owned() ? "origins<" : signature.content.mutable() ? "mut<" : "borrow<";
        result = head + result + ", " + names.join(" | ") + ">";
    }
    const waits = program.types.kind(signature.result).same(kindTask);
    let wanted = new Declaration(path, 0, result, row.rules.effects.mayFail, waits);
    const form = program.classForm(signature.result);
    if (form !== null && form.external !== null) wanted.classes.add(form.external);
    wanted.receiver = signature.receiver;
    wanted.ownerArguments = ownerArguments(program, row);
    const condition = row.rules.effects.condition;
    if (condition !== null) wanted.requires = condition;
    for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
        const input = program.input(program.at(signature.inputs, i));
        const identity = program.classForm(input.type);
        if (identity !== null && identity.external !== null) wanted.classes.add(identity.external);
        let text = textOfType(program, input.type);
        if (input.content.mutable()) text = "mut<" + text + ">";
        else if (input.content.owned() && !scalarValue(program, input.type)) text = "owned<" + text + ">";
        if (program.types.kind(input.type).same(kindCallable) && !input.content.mutable() &&
            program.types.resultBinding(input.type).access.value()) {
            wanted.callbacks.add(callbackShape(program, input.type, i, input.content.owned(), duringOnly(row, i)));
        }
        wanted.input(inputName(signature.receiver, i), text);
    }
    return move(wanted);
}

// Collect the reached modules before reading any one of them. A file can
// refer to its siblings through crate:: even during documentation discovery.
export class NativeFiles {
    private first: SourceSite | null;
    private paths: Map<string, uint32>;
    private modules: string[];
    private libraries: Library[];
    private names: Set<string>;
    private packages: { path: string, source: string, instance: string, start: uint32 }[];
    private classes: { site: ExternalType, uses: TypeId[] }[];
    lines: string[];

    constructor() {
        this.first = null;
        this.paths = new Map<string, uint32>();
        this.modules = [];
        this.libraries = [];
        this.names = new Set<string>();
        this.packages = [];
        this.classes = [];
        this.lines = [];
    }

    prepare(this: mut<NativeFiles>, reader: mut<Reader>, program: Program, options: mut<RustOptions>, plan: Plan, output: mut<Output>): Selected | null {
        let requests = new Requests();
        requests.read(reader, program, plan, output);
        if (output.refusals.count > 0) return null;
        const selected = selectExports(program, options);
        if (is<Refusal>(selected)) {
            reportEmission(output, selected);
            return null;
        }
        this.collect(plan, program, selected, output);
        if (output.refusals.count > 0) return null;
        const first = this.first;
        if (first !== null) {
            const reason = reader.tools.missing(plan.folder, true);
            if (reason !== null) {
                output.refuseAt(first.instance, first.source, first.start, "RUST_VERSION", reason);
                return null;
            }
        }
        this.dependencies(plan, reader, output);
        if (output.refusals.count > 0) return null;
        for (let i: uint32 = 0; i < rowCount(selected.selection.attributes); i += 1) {
            const row = program.attributes.at(rowAt(selected.selection.attributes, i));
            const core = row.core;
            if (core !== null && core.same(attrCname)) {
                const name = program.attributes.text(row);
                if (reader.symbols.has(name)) {
                    const site = siteOf(program, row.site);
                    output.refuseAt(site.instance, site.source, site.start, "RUST_ATTRIBUTE", "Native Rust already exports the C symbol " + name);
                }
            }
            if (!row.library) continue;
            const marker = reader.marker(row.marker);
            if (marker !== null) linkMarker(options, row.marker, marker.path, marker.derive);
        }
        this.types(program, plan, reader, options, output);
        for (let i: uint32 = 0; i < selected.providers.externals.count(); i += 1) {
            const key = selected.providers.externals.at(i);
            const row = program.external(key);
            if (row.rules.effects.runtime !== null) continue;
            if (row.rules.effects.foreignModule !== null) {
                const checked = requests.resolve(program, row, actuals(program, row));
                supply(options, program, key, checked, output);
                continue;
            }
            const link = reader.find(row.rules.id);
            if (link === null) this.resolve(plan, program, key, options, output);
            else {
                const closed = importedMember(program, row, reader, link);
                supply(options, program, key, closed, output);
            }
        }
        return move(selected);
    }

    private add(this: mut<NativeFiles>, plan: Plan, file: string, source: string): void {
        if (this.paths.has(file)) return;
        const stem = "app_" + moduleName(source) + "_native";
        let name = stem;
        for (let i: uint32 = 2; this.names.has(name); i += 1) name = `${stem}_${i}`;
        this.names.add(name);
        this.paths.set(file, this.lines.count);
        this.modules.add(name);
        this.modules.add(file);
        const path = forward(relative(plan.output, file));
        this.lines.add("#[path = " + quoted(path) + "] mod " + name + ";");
    }

    private include(this: mut<NativeFiles>, plan: Plan, site: SourceSite, output: mut<Output>): void {
        const instance = site.instance;
        const source = site.source;
        const start = site.start;
        const path = plan.native(instance, source);
        if (path === null || this.paths.has(path)) return;
        if (!existsSync(path)) {
            output.refuseAt(instance, source, start, "RUST_LINK", "Missing native file " + path);
            return;
        }
        if (this.first === null) this.first = site;
        if (instance === "project") this.add(plan, path, source);
        else {
            this.paths.set(path, 0);
            this.packages.add({ path, source, instance, start });
        }
    }

    collect(this: mut<NativeFiles>, plan: Plan, program: Program, selection: Selected, output: mut<Output>): void {
        for (let i: uint32 = 0; i < selection.providers.externals.count(); i += 1) {
            const row = program.external(selection.providers.externals.at(i));
            if (row.rules.effects.runtime !== null || row.rules.effects.foreignModule !== null) continue;
            const site = siteOf(program, row.origin);
            this.include(plan, site, output);
        }
        const selected: borrow<OutputStructs> = selection.structs;
        let types = new Map<string, uint32>();
        for (let i: uint32 = 0; i < selected.types.count(); i += 1) {
            const type = selected.types.at(i);
            const layout: borrow<ClassLayout | null> = program.classLayout(type);
            if (layout === null || layout.form.runtime !== null) continue;
            const id = layout.form.external;
            if (id === null) continue;
            const known = types.get(id);
            if (known !== null) {
                this.classes[known].uses.add(type);
                continue;
            }
            types.set(id, this.classes.count);
            const site = new ExternalType(program, id, layout);
            this.classes.add({ site: site, uses: [type] });
            this.include(plan, siteOf(program, layout.origin), output);
        }
    }

    dependencies(this: mut<NativeFiles>, plan: Plan, reader: mut<Reader>, output: mut<Output>): void {
        for (const entry of this.paths) reader.files.add(entry.key);
        if (this.modules.count > 0) this.libraries = applicationModules(plan.folder, this.modules, reader);
        let aliases = new Map<string, string>();
        let names = new Map<string, string>();
        for (const item of this.packages) {
            const folder = packageFolder(item.path);
            names.set(item.path, item.path === join(folder, "src/native.rs") ? "" : moduleName(item.source));
        }
        for (const item of this.packages) {
            const folder = packageFolder(item.path);
            if (aliases.has(folder)) continue;
            const resolved = dependency(plan.folder, folder);
            const alias = resolved[0].isEmpty ? resolved[1] : "";
            aliases.set(folder, alias);
            let selected: string[] = [];
            for (const file of this.packages) {
                if (packageFolder(file.path) === folder && !names[file.path].isEmpty) selected.add(names[file.path]);
            }
            if (alias.isEmpty || selected.count === 0) {
                if (!resolved[0].isEmpty) output.refuseAt(item.instance, item.source, item.start, "RUST_LINK", resolved[0]);
                continue;
            }
            const result = feature(plan.folder, alias, selected);
            if (result[0].isEmpty) continue;
            for (const file of this.packages) {
                if (packageFolder(file.path) !== folder || (!result[1].isEmpty && names[file.path] !== result[1])) continue;
                output.refuseAt(file.instance, file.source, file.start, "RUST_LINK", result[0]);
                break;
            }
        }
        if (output.refusals.count > 0) return;
        for (const pair of aliases) {
            let modules: string[] = [];
            let paths: string[] = [];
            for (const item of this.packages) {
                if (packageFolder(item.path) !== pair.key) continue;
                const name = names[item.path];
                paths.add(item.path);
                modules.add(name.isEmpty ? pair.value : pair.value + "::" + name);
            }
            let group = installedModules(plan.folder, pair.value, modules, reader);
            while (group.count > 0) {
                const last = group.count - 1;
                this.paths.set(paths[last], this.libraries.count);
                let lib = group.remove(last);
                reader.remember(lib);
                this.libraries.add(move(lib));
            }
        }
    }

    private classLink(plan: Plan, site: ExternalType, output: mut<Output>): Link | null {
        const path = plan.native(site.instance, site.source);
        if (path === null) return null;
        const lib: borrow<Library> = this.libraries[this.paths[path]];
        const wanted = lib.module + "::" + site.name;
        for (const item of lib.items) {
            if (!item.type || item.path !== wanted) continue;
            let link = item.link.copy();
            for (const field of lib.items) {
                if (field.owner !== item.id || field.field.isEmpty || field.link.receiver) continue;
                const parts = field.path.split("::");
                link.fields.add({ source: field.name, native: parts[parts.count - 1], type: field.field, storage: field.fieldForm });
            }
            return move(link);
        }
        const reason = lib.error.isEmpty ? "Missing Rust type " + wanted : lib.error;
        output.refuseAt(site.instance, site.source, site.start, lib.error.isEmpty ? "RUST_LINK" : lib.code, reason);
        return null;
    }

    types(program: Program, plan: Plan, reader: Reader, options: mut<RustOptions>, output: mut<Output>): void {
        for (const entry of this.classes) {
            const site = entry.site;
            let selected = reader.find(site.id);
            if (selected === null) selected = this.classLink(plan, site, output);
            const link: borrow<Link | null> = selected;
            if (link === null) continue;
            for (const type of entry.uses) {
                const problem = classFields(program, type, link);
                if (!problem.isEmpty) {
                    output.refuseAt(site.instance, site.source, site.start, "RUST_LINK", problem);
                    return;
                }
            }
            linkClass(options, site.id, link.path);
            for (const index of link.cloneOn) linkCloneOn(options, site.id, index);
            for (const trait of link.traits) linkTrait(options, site.id, trait);
            for (const field of link.fields) linkField(options, site.id, field.source, field.native, field.storage);
            for (const bound of link.bounds) {
                for (let j: uint32 = 0; j < link.parameters.count; j += 1) {
                    const at = bound.start.after(link.parameters[j] + ":");
                    if (at !== null) linkBound(options, site.id, j, bound.slice(at));
                }
            }
        }
    }

    resolve(plan: Plan, program: Program, key: ExternalId, options: mut<RustOptions>, output: mut<Output>): void {
        const row = program.external(key);
        const site = siteOf(program, row.origin);
        const path = plan.native(site.instance, site.source);
        if (path === null) return;
        const lib: borrow<Library> = this.libraries[this.paths[path]];
        if (!lib.error.isEmpty) return output.refuseAt(site.instance, site.source, site.start, lib.code, lib.error);
        const wanted = declaration(program, row, lib.module);
        const matched = compareAt(lib, wanted, actuals(program, row));
        supply(options, program, key, matched, output);
    }
}

function ownerArguments(program: Program, row: External): string[] {
    const owner = row.application.owner;
    let argumentsOfOwner: string[] = [];
    if (owner !== null) {
        for (let i: uint32 = 0; i < program.types.argumentCount(owner); i += 1) {
            argumentsOfOwner.add(textOfType(program, program.types.argument(owner, i)));
        }
    }
    return move(argumentsOfOwner);
}

function importedMember(program: Program, row: External, reader: Reader, link: Link): Match {
    const owner = row.application.owner;
    const params = actuals(program, row);
    if (owner === null || program.types.argumentCount(owner) === 0) return closeLink(link, params);
    const layout: borrow<ClassLayout | null> = program.classLayout(owner);
    const id = layout === null ? null : layout.form.external;
    const typeLink = id === null ? null : reader.find(id);
    if (typeLink === null) return new Match(null, link.path + ": missing generic owner");
    return closeMember(link, params, typeLink, ownerArguments(program, row));
}

function actuals(program: Program, row: External): string[] {
    const args = row.application.actuals;
    let texts: string[] = [];
    for (let i: uint32 = 0; i < args.count; i += 1) {
        texts.add(textOfType(program, program.at(args, i)));
    }
    return move(texts);
}

function supply(options: mut<RustOptions>, program: Program, key: ExternalId, matched: Match, output: mut<Output>): void {
    const link: borrow<Link | null> = matched.link;
    if (link === null) {
        const site = siteOf(program, program.external(key).origin);
        output.refuseAt(site.instance, site.source, site.start, "RUST_LINK", matched.error);
        return;
    }
    for (const index of link.requiresDuring) {
        const row = program.external(key);
        if (duringOnly(row, index)) continue;
        const site = siteOf(program, row.origin);
        output.refuseAt(site.instance, site.source, site.start, "RUST_LINK", "A retained native callback needs an explicit 'static bound");
        return;
    }
    for (const bound of link.bounds) {
        for (let i: uint32 = 0; i < link.arguments.count; i += 1) {
            const at = bound.start.after(link.arguments[i] + ":");
            if (at !== null) {
                linkActual(options, key.position, i, bound.slice(at));
                break;
            }
        }
    }
    linkApplication(options, program, key.position, link.path);
    if (link.requiresLoop) linkLoop(options, key.position);
    for (const value of link.conversions) linkValue(options, value);
    linkNeeds(options, link.immediate, link.waits ? link.error : null, null, link.unsafe ? "unsafe" : "safe");
}

function classFields(program: Program, type: TypeId, link: Link): string {
    const layout: borrow<ClassLayout | null> = program.classLayout(type);
    if (layout === null || layout.fields.count === 0) return "";
    let args: string[] = [];
    for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
        args.add(textOfType(program, program.types.argument(type, i)));
    }
    let fields: { name: string, type: string }[] = [];
    for (let i: uint32 = 0; i < layout.fields.count; i += 1) {
        const field = program.field(program.at(layout.fields, i));
        if (!field.restricted) fields.add({ name: field.name, type: textOfType(program, field.type) });
    }
    return compareClass(link, args, fields);
}
