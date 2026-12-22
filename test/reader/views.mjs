// Test-only dispatch for Node assertions. The checked code performs the
// traversal and validates the original receivers and reference domains.
import * as api from "./index.mjs";

const views = new Map();
for (const {owner} of api.bindings) {
    if (!owner || views.has(owner)) continue;
    views.set(owner, function View(...args) {
        if (!Object.hasOwn(View, "create")) throw TypeError("Not constructible");
        return View.create(...args);
    });
}

const choices = new WeakMap();

function inspect(value, output) {
    if (value == null) return value;
    if (output === "uint64") {
        const number = Number(value);
        if (!Number.isSafeInteger(number) || BigInt(number) !== value) throw RangeError("Inexact test counter");
        return number;
    }
    if (output === "uint32 | ReferenceIssue") {
        return typeof value === "number" ? value : inspect(value, "ReferenceIssue");
    }
    if (output.startsWith("Choice<")) {
        choices.set(value,output.slice(7,-1).split(", "));
        return value;
    }
    const view = views.get(output);
    if (view && Object.getPrototypeOf(value) !== view.prototype) Object.setPrototypeOf(value, view.prototype);
    const fields = api.fields[output];
    if (fields) for (const [name,type] of Object.entries(fields)) inspect(value[name],type);
    return value;
}

function inputs(args,modes) {
    if (!modes.includes("Location") && !modes.includes("Cell")) return args;
    const values = [];
    for (let i = 0; i < modes.length; ++i) {
        if (modes[i] === "Location") values.push([args[i]],0);
        else if (modes[i] === "Cell") values.push([args[i]]);
        else values.push(args[i]);
    }
    return values;
}

export const owners = Object.fromEntries(views);
for (const {id, owner, factory, name, output, defaults, constant, modes} of api.bindings) {
    const view = views.get(owner);
    const invoke = api[id];
    if (typeof invoke !== "function") throw Error("Missing reader " + id);
    function run(...args) {
        for (const [i, value] of defaults) if (args[i] === undefined) args[i] = value;
        if (!factory) args.unshift(this);
        return inspect(invoke(...inputs(args,modes)), output);
    }
    if (!owner) owners[name] = constant ? run() : run;
    else Object.defineProperty(factory ? view : view.prototype, name, {value:run});
}

const p = api.platform;
Object.assign(owners, {
    chooseLeft:p.chooseLeft, chooseRight:p.chooseRight, takeLeft:p.takeLeft, isLeft:p.isLeft,
    leftValue:value => inspect(p.leftValue(value),choices.get(value)?.[0] ?? ""),
    rightValue:value => inspect(p.rightValue(value),choices.get(value)?.[1] ?? ""),
    createList:p.createList, rowCount:p.rowCount, appendRow:(rows,value) => p.appendRow([rows],0,value),
    inspectCredential:p.inspectCredential, issueCredential:p.issueCredential, createAuthority:p.createAuthority,
    attach:p.attach, attached:p.attached, inspect:p.inspect, protect:p.protect, present:p.present,
    validLabel:p.validLabel, compareText:p.compareText, isUint32:p.isUint32, createFloatCodec:p.createFloatCodec,
    packFloat:(codec,value,single) => p.packFloat([codec],0,value,single),
    unpackFloat:(codec,value,single) => p.unpackFloat([codec],0,value,single),
});

export const { EvaluationLimits, ExternalModule, ExternalOperation, ExternalParameter,
    ModuleKey, ModuleMapping, ProjectLimits, ProjectRoot, SourceInput, SourceProject } = Object.fromEntries(views);

export const Accepted = "Accepted";
export const Rejected = "Rejected";
export const Invalid = "Invalid";
export const Limited = "Limited";

export function checkSource(project) {
    return inspect(api.checkSource(project), "Outcome");
}
