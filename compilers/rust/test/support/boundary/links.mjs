import * as api from "@tsonic/rust";
import { readFileSync } from "node:fs";

const native = readFileSync(new URL("./native.rs", import.meta.url), "utf8");
const operations = new Map([
    ["started", "started"],
    ["reset", "reset"],
    ["same", "same"],
    ["first", "first"],
    ["size", "size"],
    ["join", "join"],
    ["mode", "mode"],
    ["stop", "stop"],
    ["Stats.constructor", "stats"],
    ["Stats.size", "stats_size"],
    ["Stats.time", "stats_time"],
    ["point", "point"],
    ["Port.constructor", "port"],
    ["Port.at.constructor", "at"],
    ["Port.raw", "raw"],
    ["Left.constructor", "left"],
    ["Right.constructor", "right"],
    ["add", "add"],
    ["Cell.constructor", "cell"],
    ["Cell.get", "get"],
    ["Cell.echo", "echo"],
    ["Deque.constructor", "deque"],
    ["Deque.push", "push"],
    ["Deque.pop", "pop"],
    ["Deque.count", "count"],
    ["Conn.constructor", "open"],
    ["Conn.go", "go"],
    ["Conn.close", "close"],
    ["invoke", "invoke"],
    ["map", "map"],
    ["twice", "twice"],
    ["each", "each"],
    ["laterCall", "later_call"],
    ["nested", "nested"],
    ["consumer", "consumer"],
    ["forward", "forward"],
    ["It.constructor", "iterator"],
    ["It.name", "name"],
    ["It.next", "next"],
    ["readUnknown", "read_unknown"],
    ["writeUnknown", "write_unknown"],
    ["record", "record"],
    ["notes", "notes"],
    ["drain", "drain"],
    ["failClose", "fail_close"],
    ["abs(int32)", "magnitude"],
    ["abs(boolean)", "truth"],
    ["apply", "apply"],
    ["keep", "keep"],
    ["callKept", "call_kept"],
    ["B.constructor", "make"],
    ["B.value", "value"],
]);

// Library declarations in projects without a shared boundary module.
const declared = new Map([
    ["S.get", "get"],
    ["A.new", "left"],
    ["A.fun", "offset"],
    ["B.new", "right_from"],
    ["read", "same"],
    ["local", "local"],
    ["join", "join"],
    ["under", "under"],
    ["Log.new", "log"],
    ["Log.of", "from_parts"],
    ["Log.add", "log_add"],
    ["get", "read_unknown"],
    ["put", "write_unknown"],
]);

function conversion(target, input) {
    if (target === "same" && input.type === "tsonic_runtime::Text") {
        return "string";
    }
    if (!input.callback || target === "twice" || target === "later_call") {
        return "direct";
    }
    return target === "map" ? "Fn" : "FnOnce";
}

// Source attributes identify their declaration by a byte position. Choose
// a fixture by its module and operation, then link the published id.
function fixture(site, module) {
    return site.instance === "app" && site.source === module;
}

function operation(site) {
    if (site.id.startsWith("boundary#")) {
        return site.id.slice("boundary#".length);
    }
    if (!fixture(site, "boundary")) {
        return null;
    }
    if (site.name === "abs") {
        const type = site.inputs[0].type;
        if (type === "bool") {
            return "abs(boolean)";
        }
        if (type === "i32") {
            return "abs(int32)";
        }
        throw new Error("Unexpected boundary.abs input " + type);
    }
    if (site.name === "constructor" || site.name === "B") {
        return "B.constructor";
    }
    return site.method ? "B." + site.name : site.name;
}

// Each native declaration supplies one recipe for all its applications.
export function boundary(program, options) {
    const used = new Set();
    let source = native;
    for (const [i, site] of api.externals(program).entries()) {
        if (site.id === "turn#later" || (fixture(site, "turn") && site.name === "later")) {
            api.linkApplication(options, program, i, "crate::boundary::later");
            api.linkValue(options, "direct");
            api.linkNeeds(options, "none", "failure", null, "safe");
            used.add(site.id);
            continue;
        }
        const name = operation(site);
        if (name === "reset" && !used.has(site.id)) {
            source += "\npub fn reset(tx: &mut " + site.inputs[0].type + ") { tx.id += 1; }\n";
        }
        let target = name === null ? declared.get(site.id) : operations.get(name);
        if (target === undefined) {
            continue;
        }
        if (target === "cell" && !site.inputs.length) {
            target = "blank";
        }
        if (target === "consumer" && site.name === "get") {
            target = "generic_consumer";
        }
        api.linkApplication(options, program, i, "crate::boundary::" + target);
        for (const input of site.inputs) {
            api.linkValue(options, conversion(target, input));
        }
        api.linkValue(options, target === "same" ? conversion(target, site.result) : "direct");
        const fails = ["apply", "invoke", "map", "next", "call_kept", "stop", "fail_close"];
        api.linkNeeds(options, fails.includes(target) ? "failure" : "none", null, null, "safe");
        used.add(site.id);
    }
    const names = new Map([
        ["boundary#B", "B"],
        ["Log", "Log"],
        ["S", "Cell"],
        ["boundary#Cell", "Cell"],
        ["Deque", "Deque"],
        ["It", "It"],
        ["Conn", "Conn"],
        ["Port", "Port"],
        ["A", "Left"],
        ["B", "Right"],
        ["Stats", used.has("boundary#point") ? "Point" : "Stats"],
    ]);
    const linked = new Set();
    for (const site of api.externalClasses(program)) {
        const id = site.id;
        const name = fixture(site, "boundary") ? names.get("boundary#" + site.name) : names.get(id);
        if (!name || linked.has(id) || !used.size) {
            continue;
        }
        linked.add(id);
        api.linkClass(options, id, "crate::boundary::" + name);
        if (name === "Stats" || name === "B") {
            api.linkTrait(options, id, "core::cmp::PartialEq");
        }
        if (!["Deque", "Conn", "It"].includes(name)) {
            api.linkTrait(options, id, "core::clone::Clone");
        }
        if (["Left", "Right", "Port"].includes(name)) {
            api.linkTrait(options, id, "core::marker::Copy");
        }
        if (name === "Point") {
            for (const field of ["x", "y"]) {
                api.linkField(options, id, field, field, "direct");
            }
        }
    }
    return used.size === 0 ? null : source;
}
