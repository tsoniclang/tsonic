// Use the reader's selected bindings. Selection diagnoses an absent or repeated link.
import { rowAt, rowCount } from "@platform/list";
import type { JavaScriptRequest } from "../src/selection/request";
import { Output } from "@command/output/output";
import { realFolder } from "@command/package/sources";
import { Plan } from "@command/project/plan";
import {
    externals,
    linkField,
    linkFunction,
    linkNothing,
    linkNumber,
    linkObject,
    linkStatic,
    linkText,
    linkTruth,
    linkValue,
} from "../src/index";
import { providerRefusal, runtimeProblem } from "../src/selection/library";
import { JavaScriptOptions } from "../src/selection/options";
import { Reader } from "./reader";

export function link(
    request: JavaScriptRequest,
    plan: Plan,
    options: mut<JavaScriptOptions>,
    reader: mut<Reader>,
    output: mut<Output>,
): void {
    const sites = externals(request);
    for (let i: uint32 = 0; i < rowCount(sites); i += 1) {
        const site = rowAt(sites, i);
        const reason = runtimeProblem(site.foreign, site.runtime);
        if (reason === null) {
            continue;
        }
        const refusal = providerRefusal(request, i, reason);
        const at = refusal.site;
        if (at === null) {
            output.refuse(refusal.code, refusal.message);
        } else {
            output.refuseAt(at.instance, at.source, at.start, refusal.code, refusal.message);
        }
        return;
    }
    const folder = realFolder(plan.output);
    let pending = new Map<string, uint32>();
    for (let position: uint32 = 0; position < rowCount(sites); position += 1) {
        const site = rowAt(sites, position);
        if (site.runtime !== null || pending.has(site.id)) {
            continue;
        }
        pending.set(site.id, position);
        reader.site(site.id, site.instance, site.source, site.name);
    }
    reader.link(folder);
    while (reader.next()) {
        if (reader.word() === "refuse") {
            const position = pending.get(reader.text(1));
            if (position === null) {
                throw new Error("The reader refused an unknown provider");
            }
            const refusal = providerRefusal(request, position, reader.text(0));
            const site = refusal.site;
            if (site === null) {
                throw new Error("The demanding application has no site");
            }
            output.refuseAt(site.instance, site.source, site.start, refusal.code, refusal.message);
            return;
        }
        if (reader.word() === "inputFile") {
            output.uses(reader.text(0));
        } else {
            step(reader, options);
        }
    }
}

function step(reader: Reader, options: mut<JavaScriptOptions>): void {
    const word = reader.word();
    if (word === "function") {
        linkFunction(options, reader.text(0), reader.text(1), reader.text(2), reader.text(3), reader.text(4));
    } else if (word === "static") {
        linkStatic(options, reader.text(0));
    } else if (word === "value") {
        linkValue(options, reader.text(0), uint32(reader.number(1)));
    } else if (word === "object") {
        linkObject(options, reader.text(0));
    } else if (word === "field") {
        linkField(options, reader.text(0), reader.truth(1));
    } else if (word !== "fixed") {
        throw new Error(`The reader has the unknown step ${word}`);
    } else {
        linkFixed(reader, options);
    }
}

function linkFixed(reader: Reader, options: mut<JavaScriptOptions>): void {
    const name = reader.text(0);
    const form = reader.form(1);
    if (form === "null") {
        linkNothing(options, name);
    } else if (form === "text") {
        linkText(options, name, reader.text(1));
    } else if (form === "number") {
        linkNumber(options, name, reader.number(1));
    } else {
        linkTruth(options, name, reader.truth(1));
    }
}
