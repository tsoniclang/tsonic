// Runs the calls of many cases in one program of Mojo. Every output has its own folder in it.
import assert from "node:assert/strict";
import { cpSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { constants } from "node:os";
import { fileURLToPath } from "node:url";
import { buildMojo, limited, memoryCheck, scratch } from "./build.mjs";
import { write } from "./program.mjs";

const { called } = await import(new URL("../test/cases/values.mjs", import.meta.resolve("@tsonic/host/build")));

const runtime = fileURLToPath(new URL("../../dist/mojo/tsonic_runtime/", import.meta.url));
// Texts of bits, because these values have no literal.
const floats = {
    NaN: ["0x7FC00000", "0x7FF8000000000000"],
    Infinity: ["0x7F800000", "0x7FF0000000000000"],
    "-Infinity": ["0xFF800000", "0xFFF0000000000000"],
    "-0": ["0x80000000", "0x8000000000000000"],
};

const frames = readFileSync(new URL("./frames.mojo", import.meta.url), "utf8");
const support = `${frames}
from std.ffi import external_call
from std.memory import bitcast
from tsonic_runtime.frame import Task, StepFrame, CloseFrame, pollframe, endframe, taketask
from tsonic_runtime.place import Planned


def finish[E: AnyType, //, T: Movable](
    var task: Task[T], executor: E,
    step: StepFrame[E], close: CloseFrame[E],
) raises Failure -> T:
    var root = task^.takeover(executor, close)
    try:
        while not pollframe(root, executor, step):
            comptime if E == Executor:
                if not stepCase(True, rebind[Executor](executor)):
                    raise Failure("unresolved test suspension", "join")
            else:
                abort("a task with no executor suspended")
    except failure:
        endframe(root, executor, close)
        raise failure^
    return taketask[T](root, executor, close)


def drainFrames(executor: Executor):
    try:
        while stepCase(False, executor):
            pass
    except failure:
        thrown(failure)
    var ticket = lastTicket()
    while ticket:
        try:
            stopFrame(ticket.take(), executor)
        except failure:
            thrown(failure)
        ticket = lastTicket()


def retire(mut executor: Executor):
    drainFrames(executor)
    try:
        executor.close()
    except failure:
        thrown(failure)


def unexpected[T: Movable](var value: T):
    abort("a mutable input still has an owner")


def blocks() -> Int:
    prepareFrames()
    return external_call["tsonic_blocks_open", Int]()


def left(before: Int) -> Bool:
    """Says how many blocks of the heap a call has left behind."""
    _ = external_call["alarm", UInt32](UInt32(0))
    var delta = blocks() - before
    if delta != 0:
        print("left", delta, flush=True)
        return True
    return False


def begin(position: Int):
    print("call", position, flush=True)
    _ = external_call["alarm", UInt32](UInt32(20))


@no_inline
def hold[F: AnyType](function: F):
    """Uses a function without a call, so that Mojo checks all of it."""
    print("held", flush=True)


def show(value: Bool):
    print("truth", 1 if value else 0, flush=True)


def show(value: Optional[Bool]):
    if value:
        show(value.value())
    else:
        print("none", flush=True)


def show(value: Optional[String]):
    if value:
        show(value.value())
    else:
        print("none", flush=True)


def show[D: DType](value: Optional[Scalar[D]]):
    if value:
        show(value.value())
    else:
        print("none", flush=True)


def show(value: String):
    var line = String("text ")
    for byte in value.as_bytes():
        line += String(Int(byte)) + ","
    print(line, flush=True)


def show[D: DType](value: Scalar[D]):
    comptime if D == DType.float64:
        print("float64", bitcast[DType.uint64](value), flush=True)
    elif D == DType.float16:
        print("float16", bitcast[DType.uint16](value), flush=True)
    elif D == DType.bfloat16:
        print("bfloat16", bitcast[DType.uint16](value), flush=True)
    elif D == DType.float32:
        print("float32", bitcast[DType.uint32](value), flush=True)
    else:
        print(D, value, flush=True)


def show(values: List[Bool]):
    print("list", len(values), flush=True)
    for value in values:
        show(value)


def show(values: List[String]):
    print("list", len(values), flush=True)
    for value in values:
        show(value)


def show[D: DType](values: List[Scalar[D]]):
    print("list", len(values), flush=True)
    for value in values:
        show(value)


def show[D: DType, n: Int, //](values: Array[Scalar[D], n]):
    print("list", len(values), flush=True)
    for value in values:
        show(value)


# A successful result here would be outside the case format. The caller
# still owns the result on that path, even for a call that always raises.
def show[T: Planned](var value: T):
    abort("an unsupported owned result was returned")


# A failing call can have a result outside the case format. A variadic fallback loses to every exact printer.
def show[T: AnyType](*values: T):
    print("unsupported", flush=True)


def thrown(failure: Failure):
    show(failure.text)
    print("thrown", flush=True)
`;

// Escape the input once. A literal backslash before u0061 must not turn into a character escape.
function text(value) {
    const escaped = value.replace(
        /[\x00-\x1f"\\\x7f]/g,
        part => "\\x" + part.charCodeAt(0).toString(16).padStart(2, "0"),
    );
    return '"' + escaped + '"';
}

// A literal of the type that the function wants.
function literal(value, type) {
    if (Array.isArray(value)) {
        if (!type.startsWith("List[") || !type.endsWith("]")) {
            throw new Error("A list argument needs a list type");
        }
        const element = type.slice(5, -1);
        return "[" + value.map(item => literal(item, element)).join(", ") + "]";
    }
    if (value === null) {
        return "None";
    }
    if (typeof value === "string") {
        return text(value);
    }
    if (typeof value === "boolean") {
        return value ? "True" : "False";
    }
    if (typeof value === "number") {
        return type + "(" + value + ")";
    }
    if (value?.integer !== undefined) {
        return type + "(" + value.integer + ")";
    }
    if (value?.float in floats) {
        if (type === "Float16" || type === "BFloat16") {
            const raw =
                type === "Float16"
                    ? { NaN: 0x7e00, Infinity: 0x7c00, "-Infinity": 0xfc00, "-0": 0x8000 }[value.float]
                    : Number(floats[value.float][0]) >>> 16;
            return "bitcast[DType." + type.toLowerCase() + "](UInt16(" + raw + "))";
        }
        const single = type === "Float32",
            bits = floats[value.float][single ? 0 : 1];
        return "bitcast[DType.float" + (single ? "32](UInt32(" : "64](UInt64(") + bits + "))";
    }
    if (value?.float !== undefined) {
        return type + "(" + value.float + ")";
    }
    throw new Error("An argument that is not written yet");
}

// The inputs and the result of a function, from the text of the output. `read` and other words of Mojo are in backticks.
function signature(files, module, symbol) {
    const file = files.find(row => row.path === module.replaceAll(".", "/") + ".mojo");
    const name = symbol.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const found = new RegExp("^def (`?" + name + "`?)\\((.*)\\)(?: raises \\w+)?(?: -> (.*))?:$", "m").exec(file.text);
    if (found === null) {
        throw new Error("no function " + symbol + " in " + module);
    }
    const parameters = found[2] === "" ? [] : found[2].split(/, (?=(?:mut |var |ref |read )?`?\w+`?: )/);
    const aliases = new Map();
    for (const [, original, alias] of file.text.matchAll(/^from std\.prelude import (\w+) as (\w+)$/gm)) {
        aliases.set(alias, original);
    }
    const outside = type => type.replace(/\b\w+\b/g, word => aliases.get(word) ?? word);
    const types = parameters.map(input => outside(input.slice(input.indexOf(": ") + 2)));
    const mutable = parameters.map(input => input.startsWith("mut "));
    return { name: found[1], mutable, types, result: found[3] === undefined ? null : outside(found[3]) };
}

// Match only the owner. A read companion names its owner's fields in a different form.
function unionsOf(files, position) {
    const text = files.find(row => row.path === "tsonic_types.mojo")?.text ?? "";
    const owners = /^struct (Union_(?:[a-f0-9]{8}){1,2})\b[^]*?(?=^struct |^def |(?![^]))/gm;
    return [...text.matchAll(owners)].map(([body, name]) => {
        const payload = /^    var payload: Variant\[(.+)\]$/m.exec(body)?.[1];
        const arms = [...body.matchAll(/\b(?:if|elif) self\.tag == (\d+):\n\s+return armloan.*unionarm\[(\w+)\]/g)].map(
            ([, tag, type]) => ({ tag, type }),
        );
        return { name, alias: name + "_of_" + position, arms, payload };
    });
}

// A reader borrows from an owner kept alive until this single call returns.
function variantInput(union, type, value, name) {
    const arms = union.payload.split(", ");
    const own = value === null ? "NoneType" : (typeOf(value) ?? arms.find(arm => /^(?:U?Int|Float)\d+$/.test(arm)));
    if (!arms.includes(own)) {
        throw new Error("No matching arm of " + union.name + " for " + JSON.stringify(value));
    }
    const item =
        own === "NoneType"
            ? "NoneType()"
            : own === "String"
              ? "String(" + literal(value, own) + ")"
              : literal(value, own);
    const make = union.alias + "(Variant[" + union.payload + "](" + item + "))";
    return type === union.name
        ? { before: "", input: make, union }
        : { before: "var " + name + " = " + make, input: name + ".lent()", union };
}

const typeOf = value => (typeof value === "string" ? "String" : typeof value === "boolean" ? "Bool" : null);

// The statements that a call needs before it, and its input.
function given(value, type, name, unions) {
    const variant = unions.find(row => row.payload && (type === row.name || type.split("[")[0] === row.name + "Read"));
    if (variant) {
        return variantInput(variant, type, value, name);
    }
    if (value === null || !/^(?:UnionLoan|Optional\[Pointer)/.test(type)) {
        return {
            before: "",
            input: value === null && type.startsWith("UnionLoan") ? type + "(0, 0)" : literal(value, type),
            union: null,
        };
    }
    const numeric = unions.flatMap(row => row.arms).find(arm => /^(?:U?Int|Float)\d+$/.test(arm.type))?.type;
    const own = typeOf(value) ?? /Pointer\[(\w+)/.exec(type)?.[1] ?? numeric;
    if (!type.startsWith("UnionLoan")) {
        return {
            before: "var " + name + " = " + own + "(" + literal(value, own) + ")",
            // The local owner lives through the call. Match its view to the exported ABI.
            input: "rebind[" + type + "](Optional(lend(" + name + ")))",
            union: null,
        };
    }
    const union = unions.find(row => row.arms.some(arm => arm.type === own));
    if (union === undefined) {
        throw new Error("An argument that is not written yet");
    }
    const { tag } = union.arms.find(arm => arm.type === own);
    return {
        before: "var " + name + " = " + union.alias + "(armof[" + own + "](" + literal(value, own) + ", " + tag + "))",
        input: name + ".lent()",
        union,
    };
}

// Prints the arm that is there.
function shown(union, name) {
    if (union.payload) {
        const lines = ["", "", "def " + name + "(value: " + union.alias + "):"];
        for (const arm of union.payload.split(", ")) {
            lines.push("    if value.payload.isa[" + arm + "]():");
            if (arm === "NoneType") {
                lines.push('        print("none", flush=True)', "        return");
            } else {
                lines.push("        return show(value.payload[" + arm + "])");
            }
        }
        lines.push('    abort("Missing variant arm in the joined caller")', "");
        return lines.join("\n");
    }
    const arms = union.arms.map(
        ({ tag, type }) =>
            "    if value.tag == " + tag + ":\n        return show(unionarm[" + type + "](value.words))\n",
    );
    return "\n\ndef " + name + "(value: " + union.alias + "):\n" + arms.join("") + '    print("none", flush=True)\n';
}

// The module in the joined program. A part of its path can be a number or a word of Mojo.
const placed = (module, folder) => folder + module.slice("tsonic_program".length).replaceAll(/[^.]+/g, "`$&`");

function writeCall({ files, exports }, folder, row, position, shared) {
    const { module, symbol, fails } = exports.find(entry => entry.name === row.call);
    const { name, mutable, types, result: type } = signature(files, module, symbol),
        unions = unionsOf(files, position);
    // A task runs to its end, and its result is what counts.
    const waits = type?.startsWith("Task[") ?? false,
        inner = waits ? type.slice(5, -1) : type,
        result = inner === "NoneType" ? null : inner;
    const executor = types[0] === "Executor";
    const dispatchLoan =
        waits &&
        files.some(
            file =>
                file.path === "tsonic_types.mojo" && /^def stepframes\(at: Address, loop: Executor\):/m.test(file.text),
        );
    const owned = executor || dispatchLoan;
    const own = types.slice(Number(executor));
    const inputs = [
        ...(executor ? [{ input: "executor", union: null }] : []),
        ...(row.with ?? []).map((value, i) => {
            const key = "input_" + i,
                type = own[i];
            if (!mutable[i + Number(executor)]) {
                return given(value, type, key, unions);
            }
            const element = /^List\[(\w+)\]$/.exec(type)?.[1];
            const local = element && files.some(file => file.text.includes("struct " + element + "("));
            const alias = element + "_of_" + position;
            const form = local ? "List[" + alias + "]" : type;
            return {
                input: key,
                before: "var " + key + ": " + form + " = " + literal(value, type),
                head: local ? "from " + placed(module, folder) + " import " + element + " as " + alias + "\n" : "",
                end: local ? key + "^.deinit_with(unexpected[" + alias + "])" : "",
            };
        }),
    ];
    const union = unions.find(found => found.name === result),
        alias = "call_" + position,
        printer = union === undefined ? "show" : "show_" + position;
    const used = new Set([...inputs.map(input => input.union), union].filter(Boolean));
    const started = alias + "(" + inputs.map(input => input.input).join(", ") + ")",
        run = waits
            ? `finish(${started}, ${dispatchLoan ? "executor" : "empty"}, poll_${position}, close_${position})`
            : started;
    const lines = [
        ...(waits && !dispatchLoan ? ["var empty: NoneType = None"] : []),
        ...inputs.map(input => input.before).filter(Boolean),
        result === null ? (waits ? "_ = " : "") + run : printer + "(" + run + ")",
    ];
    lines.push(
        ...inputs
            .map(input => input.end)
            .filter(Boolean)
            .reverse(),
    );
    const init = owned && !shared ? "    var executor = Executor()\n" : "";
    const body =
        fails || waits
            ? "    try:\n" +
              lines.map(line => "        " + line + "\n").join("") +
              "    except failure:\n        thrown(failure)\n"
            : lines.map(line => "    " + line + "\n").join("");
    const external = shared && owned;
    const boundary = files.find(file => file.path === "tsonic_program/boundary.mojo");
    const saved = boundary?.text.includes("def releaseSaved(");
    const release = boundary ? "reset_boundary_" + position : null;
    const cleanup = saved ? "release_saved_" + position : null;
    return {
        executor: external,
        release,
        cleanup,
        head:
            (release ? "from " + folder + ".boundary import notes as " + release + "\n" : "") +
            (cleanup ? "from " + folder + ".boundary import releaseSaved as " + cleanup + "\n" : "") +
            inputs.map(input => input.head ?? "").join("") +
            "from " +
            placed(module, folder) +
            " import " +
            name +
            " as " +
            alias +
            "\n" +
            (waits
                ? `from ${folder}_types import stepframes as poll_${position}, closeframes as close_${position}\n`
                : "") +
            [...used]
                .map(type => "from " + folder + "_types import " + type.name + " as " + type.alias + "\n")
                .join(""),
        body:
            (union === undefined ? "" : shown(union, printer)) +
            "\n\ndef run_" +
            position +
            (external ? "(executor: Executor)" : "()") +
            ":\n    begin(" +
            position +
            ")\n" +
            init +
            body +
            (init ? "    retire(executor)\n" : ""),
        line: "    run_" + position + (external ? "(executor)\n" : "()\n"),
    };
}

function number(kind, digits) {
    if (/^u?int(?:8|16|32)$/.test(kind)) {
        return Number(digits);
    }
    if (/^u?int64$/.test(kind)) {
        return BigInt(digits);
    }
    const view = new DataView(new ArrayBuffer(8));
    if (kind === "float16" || kind === "bfloat16") {
        view.setUint16(0, Number(digits));
        return kind === "float16" ? view.getFloat16(0) : view.getFloat32(0);
    }
    if (kind === "float32") {
        view.setUint32(0, Number(digits));
        return view.getFloat32(0);
    }
    if (kind !== "float64") {
        throw new Error("unexpected line " + kind + " " + digits);
    }
    view.setBigUint64(0, BigInt(digits));
    return view.getFloat64(0);
}

function resultOf(lines) {
    if (lines.length === 0) {
        return called(
            () => undefined,
            [],
            value => value,
        );
    }
    const [kind, rest = ""] = lines[0].split(" ");
    if (kind === "list") {
        return called(
            () => lines.slice(1).map(valueOf),
            [],
            given => given,
        );
    }
    const value = valueOf(lines[0]);
    return lines[1] === "thrown"
        ? { throws: value }
        : called(
              () => value,
              [],
              given => given,
          );
}

function valueOf(line) {
    const [kind, rest = ""] = line.split(" ");
    return kind === "none"
        ? null
        : kind === "text"
          ? Buffer.from(rest.split(",").filter(Boolean).map(Number)).toString()
          : kind === "truth"
            ? rest === "1"
            : number(kind, rest);
}

const start =
    "from std.memory import bitcast\nfrom std.utils import Variant\nfrom std.os import abort\nfrom std.sys import argv\nfrom support import begin, blocks, hold, left, show, thrown, unexpected\nfrom tsonic_runtime.arm import UnionLoan, armof, unionarm\nfrom support import finish, retire, finishFrames\nfrom native.loop import Executor\nfrom tsonic_runtime.place import lend\n";

// A call of the same program can read the state left by an earlier one.
function together(rows) {
    // notes creates the shared boundary counter on first use. Its lifetime is the executable's.
    const notes = rows.find(row => row.release)?.release;
    let result = notes ? "    _ = " + notes + "()\n" : "";
    // releaseSaved also acquires its own process-wide cell, even when empty.
    const saved = rows.find(row => row.cleanup)?.cleanup;
    if (saved) {
        result += "    try:\n        " + saved + "()\n    except failure:\n        abort(failure.text)\n";
    }
    for (const row of rows) {
        for (const setup of row.setup ?? []) {
            result += "    " + setup.name + "()\n";
        }
    }
    result += "    if first < 0:\n        finishFrames()\n        return\n";
    for (let at = 0; at < rows.length;) {
        const row = rows[at++];
        result += "    if first <= " + row.position + ":\n        open = blocks()\n";
        if (row.shared) {
            let last = at;
            while (last < rows.length && rows[last].i === row.i) {
                last++;
            }
            const group = rows.slice(at - 1, last),
                executor = group.some(call => call.executor);
            if (executor) {
                result += "        var executor = Executor()\n";
            }
            result += group.map(call => "    " + call.line).join("");
            if (executor) {
                result += "        retire(executor)\n";
            }
            at = last;
        } else {
            result += "    " + row.line;
        }
        if (row.cleanup) {
            result +=
                "        try:\n            " +
                row.cleanup +
                "()\n        except failure:\n            thrown(failure)\n";
        }
        if (row.release) {
            result += "        _ = " + row.release + "()\n";
        }
        result += "        if left(open):\n            finishFrames()\n            return\n";
    }
    return result;
}

// Builds the program with the calls of these cases. A case that Mojo refuses is taken out, with its first error, and the others are
// built again.
function builtWithout(folder, rows, refused, options, outputs = []) {
    for (;;) {
        const used = rows.filter(row => !refused.has(row.i));
        const lines = together(used);
        write(
            folder,
            "main.mojo",
            start +
                used.map(row => row.head).join("") +
                used
                    .flatMap(row => row.setup ?? [])
                    .map(setup => setup.head)
                    .join("") +
                used.map(row => row.body).join("") +
                "\n\ndef main() raises:\n    var first = Int(argv()[1])\n    var open = blocks()\n" +
                lines +
                "    finishFrames()\n",
        );
        try {
            const expected = outputs.flatMap(({ warnings }, i) =>
                refused.has(i) || !warnings ? [] : warnings.map(line => join(folder, "case_" + i, line)),
            );
            return buildMojo(
                join(folder, "main.mojo"),
                ["-I", folder, "-Xlinker", join(folder, "blocks.o"), ...options],
                expected,
            );
        } catch (failure) {
            const before = refused.size;
            for (const [, i, text] of (failure.output ?? "").matchAll(
                /\/case_(\d+)(?:_(?:types|frames|constants)\.mojo|\/).*? (?:error|warning): (.*)/g,
            )) {
                if (!refused.has(Number(i))) {
                    refused.set(Number(i), "Mojo refuses it: " + text);
                }
            }
            // A failed generic expansion reports the error at main and the
            // instantiating case in its diagnostic chain. Attribute only
            // explicit instantiation failures in that chain.
            if (refused.size === before && failure.output?.includes(": error: function instantiation failed")) {
                for (const [, i] of failure.output.matchAll(
                    /\/case_(\d+)(?:_(?:types|frames|constants)\.mojo|\/).*? note: function instantiation failed/g,
                )) {
                    refused.set(Number(i), "Mojo refuses it: function instantiation failed");
                }
            }
            if (refused.size === before) {
                throw failure;
            }
            if (process.env.TSONIC_ERRORS) {
                console.log(failure.message);
            }
        }
    }
}

// Runs all calls. If one ends the program, the next case goes on in a new one.
function baseline(program, env, check) {
    const { code, out, errors } = limited(program, ["-1"], { env }, check);
    const balance = errors.match(/^blocks (-?\d+)$/m)?.[1];
    assert.equal(code, 0, "constant setup failed " + errors.slice(-600));
    assert.equal(out, "", "constant setup must not execute a user call");
    assert.ok(balance !== undefined && Number(balance) >= 0, "invalid constant setup count " + errors.slice(-600));
    return Number(balance);
}

function runEach(program, rows, refused, lifetime, check) {
    const found = new Map(),
        used = rows.filter(row => !refused.has(row.i));
    const env = { ...process.env, TSONIC_BLOCKS: "1" };
    const setup = used.some(row => row.setup?.length) ? baseline(program, env, check) : 0;
    for (let first = 0; first < used.length;) {
        const { code, out, errors } = limited(program, [String(used[first].position)], { env }, check);
        const balance = errors.match(/^blocks (-?\d+)$/m)?.[1];
        let delta = null;
        const parts = out
            .split(/^call \d+\n/m)
            .slice(1)
            .map(part => part.split("\n").filter(Boolean));
        parts.forEach((lines, i) => {
            const row = used[first + i],
                last = lines.at(-1);
            if (lines.includes("unsupported")) {
                refused.set(row.i, "the call returned a value outside the case format");
            }
            if (last?.startsWith("left ")) {
                assert.equal(i, parts.length - 1);
                delta = Number(lines.pop().slice(5));
            }
            found.set(row.position, lines);
        });
        first += parts.length;
        if (parts.length === 0) {
            throw new Error("the program ended with " + code + " before a call\n" + errors.slice(0, 4000));
        }
        const { i, position } = used[first - 1];
        if (code === 0) {
            if (delta === null && first !== used.length) {
                throw new Error("the comparison stopped without a block measurement after " + position);
            }
            const exit = balance === undefined ? null : Number(balance);
            lifetime.push({ i, position, build: check?.name ?? "normal", delta: delta ?? 0, baseline: setup, exit });
            if (exit !== setup || delta !== null) {
                refused.set(
                    i,
                    "blocks of the heap: call " +
                        (delta ?? 0) +
                        ", exit " +
                        (balance ?? "unmeasured") +
                        ", baseline " +
                        setup,
                );
            }
            continue;
        }
        const reason =
            code === 128 + constants.signals.SIGALRM
                ? "call " + used[first - 1].position + " exceeded 20 seconds"
                : "the program ended with " + code + " " + out.slice(-460) + "\n" + errors.slice(0, 300);
        refused.set(i, reason);
        while (first < used.length && used[first].i === i) {
            first += 1;
        }
    }
    return found;
}

// Use the generated module's bindings, including its maker and program key.
// The setup process and call process execute the very same accessors.
function constantSetup(text, module, name) {
    const accessors = new Set();
    for (const match of text.matchAll(/\bconstantplace\[[^\n]*?, programkey \+ "(?:[^"\\\n]|\\.)+", [^\]\n]+\]\(\)/g)) {
        accessors.add(match[0]);
    }
    if (accessors.size === 0) {
        return null;
    }
    const body = [...accessors].map(accessor => "    _ = " + accessor + "\n").join("");
    return {
        name,
        head: "from " + module + " import " + name + "\n",
        definition: "\n\ndef " + name + "():\n" + body,
    };
}

// The modules of an output under the name of its case.
function placeOutput(folder, i, files) {
    const setup = [];
    for (const file of files) {
        const own = file.path.startsWith("tsonic_program/")
            ? file.path.replace("tsonic_program", "case_" + i)
            : /^tsonic_(?:types|frames|constants)\.mojo$/.test(file.path)
              ? file.path.replace("tsonic", "case_" + i)
              : null;
        if (own !== null) {
            const module = own.replace(/\.mojo$/, "").replaceAll("/", ".");
            const init = constantSetup(file.text, module, "prepare_constants_" + i + "_" + setup.length);
            if (init) {
                setup.push(init);
            }
            write(
                folder,
                own,
                file.text
                    .replaceAll(/^from tsonic_program\./gm, "from case_" + i + ".")
                    .replaceAll(/^from tsonic_(types|frames|constants) import/gm, "from case_" + i + "_$1 import") +
                    (init?.definition ?? ""),
            );
        }
    }
    return setup;
}

function joinedFolder(name) {
    const folder = scratch(name);
    cpSync(runtime, join(folder, "tsonic_runtime"), { recursive: true, filter: path => !path.endsWith(".ts") });
    const native = fileURLToPath(new URL("../../../../libs/platform/mojo/src/native/", import.meta.url));
    cpSync(native, join(folder, "native"), {
        recursive: true,
        filter: path => !path.endsWith(".mojo") || !path.includes("/gpu_"),
    });
    write(folder, "support.mojo", support);
    assert.equal(limited("cc", ["-O2", "-c", "test/support/blocks.c", "-o", join(folder, "blocks.o")]).code, 0);
    return folder;
}

// Builds outputs { files, exports } that nobody calls, and gives what Mojo refuses, by the position of the output.
export function refusedByMojo(outputs) {
    const folder = joinedFolder("uncalled"),
        rows = [],
        refused = new Map();
    outputs.forEach(({ files, exports }, i) => {
        placeOutput(folder, i, files);
        for (const { module, symbol } of exports) {
            const position = rows.length,
                { name } = signature(files, module, symbol);
            rows.push({
                i,
                position,
                head: "from " + placed(module, "case_" + i) + " import " + name + " as call_" + position + "\n",
                body: "",
                line: "    hold(call_" + position + ")\n",
            });
        }
    });
    builtWithout(folder, rows, refused, []);
    return refused;
}

// `outputs` are { name, files, exports, calls, warnings? }. The answer has the results of the calls of each one.
export async function runJoined(outputs) {
    const { answers, refused } = await joinedResults(outputs);
    assert.equal(refused.size, 0, [...refused].map(([i, text]) => outputs[i].name + ": " + text).join("\n"));
    return answers;
}

// Keep the values from both executions available for comparison when other cases in the batch failed.
export async function joinedResults(outputs) {
    const folder = joinedFolder("cases"),
        rows = [],
        refused = new Map();
    outputs.forEach((output, i) => {
        const setup = placeOutput(folder, i, output.files);
        try {
            const shared =
                output.calls.length > 1 && output.files.some(file => file.path === "tsonic_program/boundary.mojo");
            for (const call of output.calls) {
                rows.push({
                    i,
                    shared,
                    setup: call === output.calls[0] ? setup : [],
                    position: rows.length,
                    ...writeCall(output, "case_" + i, call, rows.length, shared),
                });
            }
        } catch (error) {
            refused.set(i, "the test cannot call it: " + error.message);
        }
    });
    const lifetime = [];
    const found = runEach(builtWithout(folder, rows, refused, [], outputs), rows, refused, lifetime);
    const check = memoryCheck();
    console.log("Joined memory check", check.name);
    const checked = runEach(builtWithout(folder, rows, refused, check.flags, outputs), rows, refused, lifetime, check);
    for (const row of rows) {
        const first = found.get(row.position),
            second = checked.get(row.position);
        if (!refused.has(row.i) && first.join("\n") !== second.join("\n")) {
            refused.set(row.i, "another result with -O1: " + second.join(" "));
        }
    }
    const answers = outputs.map(() => []);
    for (const row of rows) {
        if (!refused.has(row.i)) {
            answers[row.i].push(await resultOf(found.get(row.position)));
        }
    }
    return { answers, refused, lifetime };
}
