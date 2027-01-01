import * as api from "@tsonic/rust";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const functions = {
    hash: { process_seed: [], unit_word: ["str", "direct"] },
    text: {
        unit_length: ["str"],
        find_units: ["str", "str", "direct"],
        compare_scalars: ["str", "str"],
        scalar_at: ["str", "direct"],
        slice_units: ["str", "direct", "direct"],
        scalar_text: ["direct"],
    },
    word_ops: { fence_acquire: [], fence_release: [], fence_acquire_release: [], fence_sequential: [] },
};

export function platformFunctions(project, options, request, source) {
    const path = request.path ?? request.specifier.slice(2);
    const module = path.split("/").at(-1).slice(0, -3);
    const text = readFileSync(new URL(path, source), "utf8");
    api.mapModule(project, request.instance, request.specifier, "native", path);
    api.describeModule(project, "native", path, path, text);
    if (module === "threads") {
        threads(project, options);
        return;
    }
    assert.ok(Object.hasOwn(functions, module), path);
    for (const [name, inputs] of Object.entries(functions[module])) {
        assert.ok(text.includes("pub fn " + name + "("), name);
        const id = module + "#" + name;
        api.declareBinding(project, id, null, name, "function", inputs.length);
        api.linkFunction(options, id, "platform_rust::" + module + "::" + name);
        for (const input of inputs) {
            api.linkValue(options, input);
        }
        api.linkValue(options, "direct");
        const failure = name === "slice_units" || name === "scalar_text";
        api.linkNeeds(options, failure ? "failure" : "none", null, null, "safe");
    }
}

function threads(project, options) {
    const members = {
        Lock: ["constructor", "enter"],
        Grant: [],
        WaitSet: ["constructor", "wait", "notifyOne", "notifyAll"],
        Handle: ["join"],
    };
    for (const [owner, names] of Object.entries(members)) {
        const path = "platform_rust::threads::" + owner;
        const id = "threads#" + owner;
        api.declareBinding(project, id, null, owner, "class", 0);
        api.linkClass(options, id, path);
        for (const name of names) {
            const constructor = name === "constructor";
            const input = name === "wait";
            const key = id + "." + name;
            api.declareBinding(project, key, owner, name, constructor ? "constructor" : "method", Number(input));
            api.linkFunction(options, key, path + "::" + (constructor ? "new" : name));
            if (!constructor) {
                api.linkValue(options, name === "join" ? "direct" : name === "leave" ? "&mut" : "&");
            }
            if (input) {
                api.linkValue(options, "&mut");
            }
            api.linkValue(options, "direct");
            api.linkNeeds(options, name === "join" || name === "enter" ? "failure" : "none", null, null, "safe");
        }
    }
    for (const name of ["start", "submit"]) {
        api.declareBinding(project, "threads#" + name, null, name, "function", 1);
    }
}

// Declare the standard-library surface imported by the checked platform
// sources. The platform's own binding attributes remain the source of facts.
function nativeType(project, id, name) {
    api.declareType(project, id, name, name, "export declare class " + name);
    api.stateFact(project, id, "whole", 0, "category", "owner");
    api.stateFact(project, id, "whole", 0, "release", "platform");
}

function effects(project, id, fails) {
    api.stateFact(project, id, "whole", 0, "fails", fails ? "yes" : "no");
    api.stateFact(project, id, "whole", 0, "reenters", "no");
    api.stateThread(project, id, "any", 0);
    api.stateRequires(project, id, "whole", 0, "nothing", null);
}

export function standard(project, options, request) {
    const name = request.specifier;
    api.mapModule(project, request.instance, name, "native", name);
    api.describeModule(project, "native", name, name, name);
    if (name === "tsonic_runtime::scope") {
        api.declareBinding(project, "scope#Group", null, "Group", "class", 0);
        api.declareBinding(project, "scope#spawn", "Group", "spawn", "method", 1);
        api.declareBinding(project, "scope#scope", null, "scope", "function", 1);
    } else if (name === "std::hint") {
        api.declareItem(
            project,
            "hint#black_box",
            "black_box",
            "black_box",
            "export declare function black_box<T>(value: owned<T>): T;",
        );
        effects(project, "hint#black_box", false);
        api.stateFact(project, "hint#black_box", "type", 0, "takes", "any");
        api.stateFact(project, "hint#black_box", "input", 0, "keeps", "no");
        api.stateFact(project, "hint#black_box", "input", 0, "escapes", "result");
        api.linkFunction(options, "hint#black_box", "std::hint::black_box");
        api.linkValue(options, "direct");
        api.linkValue(options, "direct");
        api.linkNeeds(options, "none", null, null, "safe");
    } else if (name === "std::primitive") {
        nativeType(project, "primitive#str", "str");
        api.declareMember(
            project,
            "str#as_bytes",
            "as_bytes",
            "static as_bytes(text: string): borrow<Slice<uint8>, text>;",
        );
        effects(project, "str#as_bytes", false);
        api.stateFact(project, "str#as_bytes", "input", 0, "escapes", "result");
        api.linkFunction(options, "str#as_bytes", "str::as_bytes");
        api.linkValue(options, "str");
        api.linkValue(options, "borrow");
        api.linkNeeds(options, "none", null, null, "safe");
        nativeType(project, "primitive#f64", "f64");
        for (const op of [
            "sqrt",
            "cbrt",
            "exp",
            "ln",
            "log2",
            "log10",
            "sin",
            "cos",
            "tan",
            "asin",
            "acos",
            "atan",
            "atan2",
            "sinh",
            "cosh",
            "tanh",
            "acosh",
            "asinh",
            "atanh",
            "exp_m1",
            "ln_1p",
        ]) {
            const extra = op === "atan2" ? ", x: float64" : "";
            api.declareMember(project, "f64#" + op, op, "static " + op + "(y: float64" + extra + "): float64;");
            effects(project, "f64#" + op, false);
            api.linkFunction(options, "f64#" + op, "f64::" + op);
            api.linkValue(options, "direct");
            if (extra) {
                api.linkValue(options, "direct");
            }
            api.linkValue(options, "direct");
            api.linkNeeds(options, "none", null, null, "safe");
        }
    } else if (name === "std::time") {
        api.declareType(project, "time#Instant", "Instant", "Instant", "export declare class Instant implements Copy");
        api.stateFact(project, "time#Instant", "whole", 0, "category", "handle");
        api.stateFact(project, "time#Instant", "whole", 0, "identity", "yes");
        api.linkClass(options, "time#Instant", "std::time::Instant");
        api.linkTrait(options, "time#Instant", "core::cmp::PartialEq");
        api.linkTrait(options, "time#Instant", "core::marker::Copy");
    } else if (name === "std::ffi") {
        nativeType(project, "ffi#CString", "CString");
        api.declareMember(project, "CString#new", "constructor", "constructor(bytes: owned<uint8[]>);");
        effects(project, "CString#new", true);
        api.linkClass(options, "ffi#CString", "std::ffi::CString");
        api.linkFunction(options, "CString#new", "std::ffi::CString::new");
        api.linkValue(options, "direct");
        api.linkValue(options, "direct");
        api.linkNeeds(options, "display", null, null, "safe");
    } else if (name === "std::str") {
        api.declareItem(
            project,
            "str#from_utf8",
            "from_utf8",
            "from_utf8",
            "export declare function from_utf8(bytes: Slice<uint8>): string;",
        );
        effects(project, "str#from_utf8", true);
        api.stateFact(project, "str#from_utf8", "input", 0, "escapes", "no");
        api.linkFunction(options, "str#from_utf8", "std::str::from_utf8");
        api.linkValue(options, "&");
        api.linkValue(options, "copy-str");
        api.linkNeeds(options, "display", null, null, "safe");
    } else {
        assert.fail("No native fixture for " + name);
    }
}
