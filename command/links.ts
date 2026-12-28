// How the output reaches functions without a body: the steps of the reader, and the exports of native files.
import { List, rowAt, rowCount } from "@platform/list";
import type { JavaScriptRequest } from "../src/selection/request";
import { Output } from "@command/output/output";
import { realFolder, shown } from "@command/package/sources";
import { Plan } from "@command/project/plan";
import { existsSync } from "node:fs";
import { ExternalSite, externals, linkField, linkFunction, linkNothing, linkNumber, linkObject, linkStatic, linkText, linkTruth,
    linkValue } from "../src/index";
import { providerRefusal, runtimeProblem } from "../src/selection/library";
import { JavaScriptOptions } from "../src/selection/options";
import { bindings } from "./projection";
import { Reader, exported, named, pathTo } from "./reader";

const code = "JS_PROVIDER";

export function link(request: JavaScriptRequest, plan: Plan, options: mut<JavaScriptOptions>, reader: mut<Reader>, output: mut<Output>): void {
    const sites = externals(request);
    for (let i: uint32 = 0; i < rowCount(sites); i += 1) {
        const site = rowAt(sites, i);
        const reason = runtimeProblem(site.foreign, site.runtime);
        if (reason === null) continue;
        const refusal = providerRefusal(request, i, reason);
        const at = refusal.site;
        if (at === null) output.refuse(refusal.code, refusal.message);
        else output.refuseAt(at.instance, at.source, at.start, refusal.code, refusal.message);
        return;
    }
    bindings(request.program, plan, reader);
    const folder = realFolder(plan.output);
    linkNative(sites, plan, folder, options, output);
    if (output.refusals.count !== 0) return;
    let supplied = new Map<string, uint32>();
    for (let position: uint32 = 0; position < rowCount(sites); position += 1) {
        const site = rowAt(sites, position);
        if (site.runtime !== null || supplied.has(site.id)) continue;
        supplied.set(site.id, position);
        reader.site(site.id, site.instance, site.source, site.name);
    }
    reader.link(folder);
    while (reader.next()) {
        if (reader.word() === "moduleRefusal") {
            const row = request.program.moduleRequest(uint32(reader.number(0)));
            const owner = request.program.module(row.module);
            output.refuseAt(owner.packageInstance, owner.name, request.program.site(row.origin).start, code, reader.text(1));
            return;
        }
        if (reader.word() === "refuse") {
            const position = supplied.get(reader.text(1));
            if (position === null) throw new Error("The reader refused an unknown provider");
            const refusal = providerRefusal(request, position, reader.text(0));
            const site = refusal.site;
            if (site === null) throw new Error("The demanding application has no site");
            output.refuseAt(site.instance, site.source, site.start, refusal.code, refusal.message);
            return;
        }
        step(reader, options);
    }
}

function step(reader: Reader, options: mut<JavaScriptOptions>): void {
    const word = reader.word();
    if (word === "function") linkFunction(options, reader.text(0), reader.text(1), reader.text(2), reader.text(3), reader.text(4));
    else if (word === "static") linkStatic(options, reader.text(0));
    else if (word === "value") linkValue(options, reader.text(0), uint32(reader.number(1)));
    else if (word === "object") linkObject(options, reader.text(0));
    else if (word === "field") linkField(options, reader.text(0), reader.truth(1));
    else if (word !== "fixed") throw new Error(`The reader has the unknown step ${word}`);
    else linkFixed(reader, options);
}

function linkFixed(reader: Reader, options: mut<JavaScriptOptions>): void {
    const name = reader.text(0);
    const form = reader.form(1);
    if (form === "null") linkNothing(options, name);
    else if (form === "text") linkText(options, name, reader.text(1));
    else if (form === "number") linkNumber(options, name, reader.number(1));
    else linkTruth(options, name, reader.truth(1));
}

function has(names: string[], name: string): boolean {
    for (const other of names) if (other === name) return true;
    return false;
}

// The import of each native file. Node is asked once for all libraries.
function importsOf(sites: List<ExternalSite>, plan: Plan, folder: string): Map<string, string> {
    let imports = new Map<string, string>();
    let asked = new Set<string>();
    let paths: string[] = [];
    for (let position: uint32 = 0; position < rowCount(sites); position += 1) {
        const site = rowAt(sites, position);
        if (site.runtime !== null || site.moduleLink) continue;
        const path = plan.native(site.instance, site.source);
        if (path === null || !existsSync(path)) continue;
        if (site.instance === "project") imports.set(path, pathTo(folder, path));
        else if (asked.add(path)) paths.add(path);
    }
    const names = named(folder, paths);
    for (let position: uint32 = 0; position < paths.count; position += 1) imports.set(paths[position], names[position]);
    return move(imports);
}

function linkNative(sites: List<ExternalSite>, plan: Plan, folder: string, options: mut<JavaScriptOptions>, output: mut<Output>): void {
    const imports = importsOf(sites, plan, folder);
    let files = new Map<string, string[]>();
    let refused = new Set<string>();
    let linked = new Set<string>();
    for (let position: uint32 = 0; position < rowCount(sites); position += 1) {
        const site = rowAt(sites, position);
        if (site.runtime !== null || site.moduleLink) continue;
        const path = plan.native(site.instance, site.source);
        if (path === null) continue;
        if (!linked.add(site.id)) continue;
        const wanted = site.declaringClass ?? site.name;
        const present = existsSync(path);
        if (present && !files.has(path)) {
            const { names, files: inputs } = exported(path);
            for (const file of inputs) output.uses(file);
            files.set(path, move(names));
        }
        if (!present || !has(files[path], wanted)) {
            // A class is refused once, at its first function.
            const reason = present ? `The native file ${shown(path)} does not export ${wanted}.` : `There is no native file ${shown(path)} for ${wanted}.`;
            if (refused.add(reason)) output.refuseAt(site.instance, site.source, site.start, code, reason);
            continue;
        }
        if (site.plain && !has(files[path], `${wanted}#${site.name}`)) {
            const reason = `The object of ${wanted}.${site.name} is plain data and has no methods. The native file ${shown(path)} needs static ${site.name}(${wanted.lower()}).`;
            output.refuseAt(site.instance, site.source, site.start, code, reason);
            continue;
        }
        if (site.method && !site.plain) {
            linkFunction(options, site.id, "native", "", "object", site.name);
            continue;
        }
        linkFunction(options, site.id, site.constructs ? "native new" : "native", imports[path], "named", wanted);
        if (site.declaringClass !== null && !site.constructs) linkStatic(options, site.name);
    }
}
