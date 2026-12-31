// Each program supplies its own transaction and implements the callback trait of this module.
import { readFileSync } from "node:fs";
import * as api from "@tsonic/mojo";

const module = "tsonic_program.boundary";
const operations = new Map([
    ["failClose", { raises: true }],
    ["abs(int32)", { name: "magnitude" }],
    ["abs(boolean)", { name: "truth" }],
    ["apply", { trait: "Get", raises: true }],
    ["keep", { trait: "OwnedGet" }],
    ["callKept", { raises: true }],
    ["join", { name: "paths" }],
    ["map", { name: "transform", trait: "Transform", input: 1, raises: true }],
    ["twice", { trait: "Tick" }],
    ["invoke", { trait: "OwnedGet", raises: true }],
    ["stop", { raises: true }],
    ["Port.at.constructor", { owner: "Port" }],
]);

function operation(site) {
    if (site.id.startsWith("boundary#")) {
        return site.id.slice("boundary#".length);
    }
    if (site.instance !== "app") {
        return null;
    }
    if (site.source === "entry" && site.name === "read" && site.declaringClass === null) {
        return "read";
    }
    if (site.source === "native.ts") {
        if (site.declaringClass === "Cell") {
            return site.constructs ? "Cell.constructor" : site.name === "get" ? "Cell.echo" : null;
        }
        if (site.name !== "abs" && site.name !== "same" && site.name !== "first") {
            return null;
        }
    } else if (site.source !== "boundary") {
        return null;
    }
    if (site.name === "abs") {
        return new Map([
            ["Int32", "abs(int32)"],
            ["Bool", "abs(boolean)"],
        ]).get(site.inputs[0].type);
    }
    if (site.declaringClass !== null) {
        return site.declaringClass + "." + (site.constructs ? "constructor" : site.name);
    }
    return site.name;
}

function link(options, site, key) {
    const parts = key.split("."),
        member = parts.pop();
    const row = operations.get(key) ?? {};
    const owner = row.owner ?? parts.join(".");
    const name = member === "constructor" ? "__init__" : key === "same" && site.name === "read" ? "read" : member;
    api.linkFunction(options, site.id, module, owner, row.name ?? name);
    if (row.trait) {
        api.linkCallback(options, row.input ?? 0, module, row.trait);
    }
    api.linkNeeds(options, row.raises ?? false);
}

// A description may rename a native class, including the two operands of an operator.
function struct(name, used) {
    if (name === "S") {
        return "Cell";
    }
    if (name === "Stats" && used.has("boundary#point")) {
        return "Point";
    }
    if (name === "A" && used.has("boundary#Left.constructor")) {
        return "Left";
    }
    if (name === "B" && used.has("boundary#Right.constructor")) {
        return "Right";
    }
    return name;
}

// Reader descriptions also supply IDs for their local classes.
const local = new Set(["S", "Deque", "Stats", "Port", "It", "Conn", "A", "B"]);

export function linkBoundary(program, options, linked = new Set()) {
    const used = new Set();
    for (const site of api.externals(program)) {
        const key = operation(site);
        if (!key || linked.has(site.id)) {
            continue;
        }
        link(options, site, key);
        linked.add(site.id);
        used.add("boundary#" + key);
    }
    for (const { id, name, instance, source } of api.externalClasses(program)) {
        const authored = instance === "app" && (source === "boundary" || (source === "native.ts" && name === "Cell"));
        if (!authored && !id.startsWith("boundary#") && (!used.size || !local.has(id))) {
            continue;
        }
        api.linkClass(options, id, module, struct(name, used));
        linked.add(id);
    }
    return used;
}

const read = name => readFileSync(new URL("./boundary/" + name + ".mojo", import.meta.url), "utf8");
const classes = read("operations"),
    callbacks = read("callbacks");

// The release programs have one synchronous sequence of Int32.
export const started = sequence => `
from tsonic_runtime.frame import takeitem
from tsonic_types import ${sequence}


def started(var items: ${sequence}) -> ${sequence}:
    try:
        var found = items^.next(NoneType())
        if found is not None:
            var at = found.take()
            _ = takeitem[Int32](at)
            return ${sequence}(at)
    except failure:
        abort("The release sequence failed before its first yield")
    abort("Expected a yield before release")
`;

const reset = `
from tsonic_program.app.boundary import Tx


def reset(mut tx: Tx):
    tx.id += 1
`;

export function boundaryFiles(files, used) {
    if (used.size === 0) {
        return files;
    }
    let text = classes;
    if (used.has("boundary#started")) {
        const types = files.find(file => file.path === "tsonic_types.mojo");
        const [sequence] = types.text.matchAll(/^struct (Sequence_[0-9a-f]+)\b/gm);
        text += started(sequence[1]);
    }
    if (used.has("boundary#reset")) {
        text += reset;
    }
    const retained = used.has("boundary#keep") || used.has("boundary#callKept");
    if ([...used].some(id => operations.get(id.slice("boundary#".length))?.trait) || retained) {
        text += "\n" + callbacks;
    }
    return [...files, { path: "tsonic_program/boundary.mojo", text }];
}
