import type { Origin } from "@core/storage/origin";
import type { Output } from "@command/output/output";
import type { Plan } from "@command/project/plan";
import { dirname, join } from "node:path";
import { existsSync } from "node:fs";
import type { External, ModuleRequest } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import { siteOf } from "@program/targets/refusal";
import { optionalPayload } from "@program/types/type-contents";
import { textOfType } from "@program/types/type-text";
import { kindBoolean, kindList, kindNominal, kindSlice, kindString, kindTask, kindVoid } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { constantAccess } from "../src/selection/links";
import { Reader } from "../libraries/describe";
import { Item, Library, Link } from "../libraries/links";
import { closeLink, compareTypes, Declaration, Match } from "../libraries/native";

export function packageFolder(path: string): string {
    let folder = dirname(path);
    while (!existsSync(join(folder, "tsonic.json"))) {
        const parent = dirname(folder);
        if (parent === folder) break;
        folder = parent;
    }
    return folder;
}

// The key stays private to one Program. Two package instances can give
// their declarations the same contract id and the same relative path.
function key(program: Program, origin: Origin, id: string): string {
    const site = siteOf(program, origin);
    return site.instance + "\u0000" + site.source + "\u0000" + `${site.start}` + "\u0000" + id;
}

export class Requests {
    private rows: Link[];
    private keys: Map<string, uint32>;

    constructor() {
        this.rows = [];
        this.keys = new Map<string, uint32>();
    }

    read(this: mut<Requests>, reader: mut<Reader>, program: Program, plan: Plan, output: mut<Output>): void {
        let modules: Library[] = [];
        let indexes = new Map<string, uint32>();
        for (let i: uint32 = 0; i < program.moduleRequests(); i += 1) {
            const row = program.moduleRequest(i);
            const requested = row.rules.effects.foreignModule;
            if (requested === null) continue;
            const site = siteOf(program, row.origin);
            const path = plan.native(site.instance, site.source);
            if (path === null && site.instance !== "project") {
                output.refuseAt(site.instance, site.source, site.start, "RUST_LINK", "Missing declaring Rust package");
                continue;
            }
            const folder = site.instance === "project" || path === null ? plan.folder : packageFolder(path);
            const source = folder + "\u0000" + requested.module;
            if (!indexes.has(source)) {
                indexes.set(source, modules.count);
                modules.add(reader.read(folder, requested.module));
            }
            const matched = choose(program, row, modules[indexes[source]], reader);
            const link: borrow<Link | null> = matched.link;
            if (link === null) {
                output.refuseAt(site.instance, site.source, site.start, "RUST_LINK", matched.error);
                continue;
            }
            this.keys.set(key(program, row.origin, row.rules.id), this.rows.count);
            this.rows.add(link.copy());
        }
    }

    resolve(program: Program, row: External, actuals: string[]): Match {
        const at = this.keys.get(key(program, row.origin, row.rules.id));
        if (at === null) return new Match(null, "Missing checked Rust module request");
        const link: borrow<Link> = this.rows[at];
        if (actuals.count === 0) return new Match(link.copy(), "");
        return closeLink(link, actuals);
    }
}

function choose(program: Program, row: ModuleRequest, lib: Library, reader: Reader): Match {
    if (!lib.error.isEmpty) return new Match(null, lib.error);
    const requested = row.rules.effects.foreignModule;
    if (requested === null) return new Match(null, "Missing platform module identity");
    const path = lib.module + "::" + requested.name;
    let found: Link | null = null;
    let reason = "No Rust function " + path;
    for (const item of lib.items) {
        if (!item.owner.isEmpty || item.type || item.link.path !== path) continue;
        const result = item.link.inputs.count;
        if (item.link.conversions.count !== result + 1 || constantAccess(item.link.conversions[result])) continue;
        const wanted = declaration(program, row, item, reader);
        if (wanted === null) {
            reason = path + ": incompatible native type, origin or generic arity";
            continue;
        }
        const match = projection(item.link, wanted, row.arity);
        const picked: borrow<Link | null> = match.link;
        if (picked === null) {
            reason = match.error;
            continue;
        }
        if (found !== null) return new Match(null, path + ": ambiguous Rust projection");
        found = picked.copy();
    }
    if (found === null) return new Match(null, reason);
    return new Match(move(found), "");
}

function projection(link: Link, wanted: Declaration, arity: uint32): Match {
    if (arity !== 0) return compareTypes(new Match(link.copy(), ""), wanted, true);
    let actuals: string[] = [];
    for (const parameter of link.parameters) {
        let actual = "";
        for (let i: uint32 = 0; i < link.inputs.count && i < wanted.inputs.count; i += 1) {
            const pattern = link.inputs[i];
            const value = wanted.inputs[i];
            let text = "";
            if (pattern === parameter) text = value;
            else if (pattern === "mut<" + parameter + ">" && value.startsWith("mut<")) {
                text = value.slice(value.start.after("mut<") ?? value.end, value.findLast(">") ?? value.end);
            } else if (pattern === "owned<" + parameter + ">") {
                text = value.startsWith("owned<") ? value.slice(value.start.after("owned<") ?? value.end, value.findLast(">") ?? value.end) : value;
            }
            if (text.isEmpty) continue;
            if (!actual.isEmpty && actual !== text) return new Match(null, link.path + ": conflicting type arguments");
            actual = text;
        }
        if (actual.isEmpty && link.result === parameter) actual = wanted.result;
        if (actual.isEmpty) return new Match(null, link.path + ": undetermined type argument");
        actuals.add(actual);
    }
    return compareTypes(closeLink(link, actuals), wanted, true);
}

function declaration(program: Program, row: ModuleRequest, item: Item, reader: Reader): Declaration | null {
    const signature = row.signature;
    const link: borrow<Link> = item.link;
    if (row.arity !== 0 && row.arity !== link.parameters.count) return null;
    if (row.arity !== 0 && link.inputs.count !== 0 && link.conversions[link.inputs.count - 1] === "raw-variadic"
        && !row.plain(program.types, 0)) return null;
    const result = program.types.resultType(signature);
    let text = projected(program, row, result, item, reader);
    if (text === null) return null;
    const binding = program.types.resultBinding(signature);
    if (!binding.access.value() || binding.count() !== 0) {
        let names: string[] = [];
        for (let i: uint32 = 0; i < binding.count(); i += 1) {
            const origin = binding.at(i);
            const position = origin.parameter;
            if (position === null || origin.fieldCount() !== 0) return null;
            names.add(`arg${position}`);
        }
        const head = binding.access.value() ? "origins<" : binding.access.mutable() ? "mut<" : "borrow<";
        text = head + text + ", " + names.join(" | ") + ">";
    }
    const effects = row.rules.effects;
    let wanted = new Declaration(link.path, 0, text, effects.mayFail, program.types.kind(result).same(kindTask));
    wanted.requires = effects.condition ?? "";
    for (let i: uint32 = 0; i < program.types.parameterCount(signature); i += 1) {
        const type = program.types.parameterType(signature, i);
        const access = program.types.parameterAccess(signature, i);
        let input = projected(program, row, type, item, reader);
        if (input === null) return null;
        const nullable = optionalPayload(program, type);
        const kind = program.types.kind(nullable ?? type);
        if (access.mutable()) input = "mut<" + input + ">";
        else if (access.owned() && !kind.numeric() && !kind.same(kindBoolean)) input = "owned<" + input + ">";
        wanted.input(`arg${i}`, input);
    }
    return move(wanted);
}

function variadicType(item: Item, type: TypeId, program: Program, row: ModuleRequest): boolean {
    const count = item.link.inputs.count;
    return count !== 0 && row.arity === 0 && item.link.conversions[count - 1] === "raw-variadic" &&
        program.types.parameterCount(row.signature) === count && program.types.parameterType(row.signature, count - 1).same(type);
}

// Spelling is used only after checking the declaration identity in
// the installed reader. Local records do not stand for Rust classes.
function projected(program: Program, row: ModuleRequest, type: TypeId, item: Item, reader: Reader): string | null {
    const parameter = row.parameter(program.types, type);
    if (parameter !== null) return item.link.parameters[parameter];
    const kind = program.types.kind(type);
    if (kind.numeric() || kind.same(kindBoolean) || kind.same(kindVoid) || kind.same(kindString)) return textOfType(program, type);
    const payload = optionalPayload(program, type);
    if (payload !== null) {
        const inner = projected(program, row, payload, item, reader);
        return inner === null ? null : inner + " | null";
    }
    let name = "";
    if (kind.same(kindSlice)) name = "Slice";
    else if (kind.same(kindList)) name = "List";
    else if (kind.same(kindTask)) name = "Task";
    else if (kind.same(kindNominal)) {
        const form = program.classForm(type);
        if (form === null) return null;
        const id = form.external;
        if ((form.runtime ?? "") === "pointer.Pointer") name = "Pointer";
        else {
            if (id === null) return null;
            if (variadicType(item, type, program, row)) {
                const native = reader.find(id);
                return native !== null && native.plain ? textOfType(program, type) : null;
            }
            for (const dependency of item.dependencies) {
                if (reader.identifies(id, dependency, item)) {
                    const parts = dependency.split("::");
                    name = parts[parts.count - 1];
                }
            }
            if (name.isEmpty) return null;
        }
    } else return null;
    let argumentsOfType: string[] = [];
    for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
        const part = projected(program, row, program.types.argument(type, i), item, reader);
        if (part === null) return null;
        argumentsOfType.add(part);
    }
    return argumentsOfType.count === 0 ? name : name + "<" + argumentsOfType.join(", ") + ">";
}
