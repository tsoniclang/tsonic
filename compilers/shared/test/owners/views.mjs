// Calls the compiled functions as methods, so that a test reads like the source of the frontend.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const root = JSON.parse(await readFile(".temp/owners.json", "utf8"));
const api = await import(pathToFileURL(join(root, "index.mjs")));

const views = new Map();
for (const { owner } of api.bindings) {
    if (!owner || views.has(owner)) {
        continue;
    }
    views.set(owner, function View(...args) {
        if (!Object.hasOwn(View, "create")) {
            throw TypeError("Not constructible");
        }
        return View.create(...args);
    });
}

const choices = new WeakMap();

function inspect(value, output) {
    if (value == null) {
        return value;
    }
    if (output === "NumericBits | IntegerOverflow") {
        const payload = value.value;
        return inspect(payload, "word3" in payload ? "NumericBits" : "IntegerOverflow");
    }
    if (output === "uint64") {
        const number = Number(value);
        if (!Number.isSafeInteger(number) || BigInt(number) !== value) {
            throw RangeError("Inexact test counter");
        }
        return number;
    }
    if (output.startsWith("Choice<")) {
        choices.set(value, output.slice(7, -1).split(", "));
        return value;
    }
    const view = views.get(output);
    if (view && Object.getPrototypeOf(value) !== view.prototype) {
        Object.setPrototypeOf(value, view.prototype);
    }
    const fields = api.fields[output];
    if (fields) {
        for (const [name, type] of Object.entries(fields)) {
            inspect(value[name], type);
        }
    }
    return value;
}

function inputs(args, modes) {
    if (!modes.includes("Location") && !modes.includes("Cell")) {
        return args;
    }
    const values = [];
    for (let i = 0; i < modes.length; ++i) {
        if (modes[i] === "Location") {
            values.push([args[i]], 0);
        } else if (modes[i] === "Cell") {
            values.push([args[i]]);
        } else {
            values.push(args[i]);
        }
    }
    return values;
}

export const owners = Object.fromEntries(views);
for (const { id, owner, factory, name, output, defaults, constant, modes } of api.bindings) {
    const view = views.get(owner);
    const invoke = api[id];
    if (typeof invoke !== "function") {
        throw Error("Missing export " + id);
    }
    function run(...args) {
        for (const [i, value] of defaults) {
            if (args[i] === undefined) {
                args[i] = value;
            }
        }
        if (!factory) {
            args.unshift(this);
        }
        return inspect(invoke(...inputs(args, modes)), output);
    }
    if (!owner) {
        owners[name] = constant ? run() : run;
    } else {
        Object.defineProperty(factory ? view : view.prototype, name, { value: run });
    }
}

const p = api.platform;
Object.assign(owners, {
    isLeft: p.isLeft,
    leftValue: value => inspect(p.leftValue(value), choices.get(value)?.[0] ?? ""),
    rightValue: value => inspect(p.rightValue(value), choices.get(value)?.[1] ?? ""),
    createList: p.createList,
    rowCount: p.rowCount,
    appendRow: (rows, value) => p.appendRow([rows], 0, value),
    validLabel: p.validLabel,
    isUint32: p.isUint32,
    createFloatCodec: p.createFloatCodec,
    packFloat: (codec, value, single) => p.packFloat([codec], 0, value, single),
    unpackFloat: (codec, value, single) => p.unpackFloat([codec], 0, value, single),
});
