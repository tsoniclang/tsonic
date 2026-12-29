import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validateOptions } from "./scripts/configuration.mjs";
import { validateSources } from "./scripts/modules.mjs";
import * as author from "./scripts/author.mjs";

const reader = fileURLToPath(new URL("./src/index.ts", import.meta.url));
const builds = new WeakMap();
const fields = [
    "prefix",
    "provider",
    "consumerPackage",
    "consumers",
    "systems",
    "resources",
    "output",
    "runtime",
    "dependencies",
    "sources",
    "readers",
    "internal",
    "threads",
];

function only(value, allowed, label) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        throw Error("Expected " + label);
    }
    for (const key of Object.keys(value)) {
        if (!allowed.includes(key)) {
            throw Error("Unknown " + label + " field " + key);
        }
    }
}

function validate(settings) {
    only(settings, fields, "library");
    validateOptions(settings);
    validateSources(settings);
    const { resources = [], dependencies = [] } = settings;
    if (!Array.isArray(resources) || !Array.isArray(dependencies)) {
        throw Error("Expected resources and dependencies lists");
    }
    for (const resource of resources) {
        only(resource, ["retire", "closed"], "resource");
        only(resource.closed, ["kind", "code", "message"], "closed failure");
        if (typeof resource.retire !== "string" || !resource.retire) {
            throw Error("Expected retirement name");
        }
    }
    for (const path of [settings.output, settings.runtime, ...dependencies]) {
        if (path !== undefined && typeof path !== "string") {
            throw Error("Expected project-relative path");
        }
    }
}

export function stageCommand(commandPackage, destination) {
    return commandPackage(resolve(destination), reader);
}

export function prepareLibrary(producer, destination, settings) {
    validate(settings);
    const build = author.prepareLibrary(producer, destination, settings);
    const handle = Object.freeze({ project: build.project });
    builds.set(handle, build);
    return handle;
}

function prepared(handle) {
    if (!builds.has(handle)) {
        throw Error("Expected the original prepared library");
    }
    return builds.get(handle);
}

export function stageSystem(handle, messages) {
    return author.stageSystem(prepared(handle), messages);
}

export function packLibrary(handle, messages, otherSystems = {}) {
    const build = prepared(handle);
    only(otherSystems, Object.keys(build.result.facts.archives), "system");
    return author.packLibrary(build, messages, otherSystems);
}
