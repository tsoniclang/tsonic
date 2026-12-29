// Each program supplies its own transaction and implements the callback trait of this module.
import { readFileSync } from "node:fs";
import * as api from "@tsonic/mojo";

const module = "tsonic_program.boundary";
const operations = new Map([
    ["record", { state: "Count" }],
    ["notes", { state: "Count" }],
    ["drain", { state: "Count" }],
    ["started", { loop: true }],
    ["failClose", { state: "Count", raises: true }],
    ["abs(int32)", { name: "magnitude" }],
    ["abs(boolean)", { name: "truth" }],
    ["apply", { trait: "Get", raises: true }],
    ["keep", { trait: "Get", state: "Saved" }],
    ["callKept", { state: "Saved", loop: true, raises: true }],
    ["join", { name: "paths" }],
    ["map", { name: "transform", trait: "Transform", input: 1, raises: true }],
    ["twice", { trait: "Tick" }],
    ["invoke", { trait: "Get", raises: true }],
    ["stop", { raises: true }],
    ["Port.at.constructor", { owner: "Port" }],
    ["Conn.go", { state: "Count" }],
    ["Conn.close", { state: "Count" }],
]);

function operation(site) {
    if (site.id.startsWith("boundary#")) {
        return site.id.slice("boundary#".length);
    }
    if (site.instance !== "app" || site.source !== "boundary") {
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
    api.linkNeeds(options, row.raises ?? false, !!row.trait || !!row.loop, row.state ?? "");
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
        const authored = instance === "app" && source === "boundary";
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

const ordinary = `
struct Count(Defaultable, Movable):
    var values: List[Int32]

    def __init__(out self):
        self.values = []


def record(mut count: Count, n: Int32):
    count.values.append(n)


def notes(mut count: Count) -> List[Int32]:
    var taken = count.values^
    count.values = []
    return taken^


def drain(mut count: Count) -> Int32:
    var n: Int32 = 0
    for value in notes(count):
        n += value
    return n


def failClose(mut count: Count) raises:
    record(count, 1)
    raise Error("close")


def magnitude(n: Int32) -> Int32:
    return abs(n)


def truth(flag: Bool) -> Bool:
    return flag


@fieldwise_init
struct B(ImplicitlyCopyable, Movable):
    var n: Int32

    def value(self) -> Int32:
        return self.n
`;

// The release programs have one synchronous sequence of Int32.
const started = sequence => `
from std.os import abort
from tsonic_runtime.frame import takeitem
from tsonic_runtime.loop import Loop
from tsonic_types import ${sequence}


def started(mut loop: Loop, var items: ${sequence}) -> ${sequence}:
    try:
        var found = items^.next(loop)
        if found is not None:
            var at = found.unsafe_value()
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

const invoke = `
from tsonic_runtime.callback import Callback
from tsonic_runtime.fault import Failure
from tsonic_runtime.loop import Loop


trait Get(Callback):
    def invoke(self, mut loop: Loop) raises Failure -> Int32:
        ...


def apply[F: Get, //](mut loop: Loop, f: F) raises Failure -> Int32:
    return f.invoke(loop)
`;

const saved = `
from tsonic_runtime.inbox import Token
from tsonic_runtime.loop import Handler, Timer, waitssender
from tsonic_runtime.task import Pending, Sender


struct Saved(Defaultable, Movable):
    var timer: Optional[Timer]
    var answer: Optional[Token]

    def __init__(out self):
        self.timer = None
        self.answer = None


@fieldwise_init
struct Kept[F: Get](Handler, not Deinitable):
    var f: Self.F
    var answer: Optional[Sender[Int32]]

    def call(mut self, mut loop: Loop) raises Failure -> Optional[UInt64]:
        var result = self.f.invoke(loop)
        self.answer.take().send(result)
        return None

    def end(deinit self, mut loop: Loop) raises Failure:
        self.f^.end(loop)


def keep[F: Get, //](mut loop: Loop, mut saved: Saved, var f: F):
    if saved.timer:
        loop.cancel(saved.timer.take())
        loop.leave(saved.answer.take())
    var token = loop.begin(waitssender)
    var answer = Sender[Int32](loop.outside.value().inbox, token)
    saved.answer = token
    saved.timer = loop.call(0, Kept[F](f^, answer^))


def callKept(mut loop: Loop, mut saved: Saved) raises Failure -> Int32:
    if not saved.timer:
        raise Failure("No saved callback", "callKept")
    saved.timer = None
    var pending = Pending[Int32](0, saved.answer.take())
    return loop.finish(pending^, "callKept")
`;

export function boundaryFiles(files, used) {
    if (used.size === 0) {
        return files;
    }
    let text = ordinary;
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
        text += invoke + "\n" + callbacks;
    }
    if (
        [...used].some(
            id => !["reset", "record", "notes", "drain", "failClose", "started"].includes(id.slice("boundary#".length)),
        )
    ) {
        text += "\n" + classes;
    }
    if (retained) {
        text += saved;
    }
    return [...files, { path: "tsonic_program/boundary.mojo", text }];
}
