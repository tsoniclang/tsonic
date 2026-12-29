import assert from "node:assert/strict";
import { cpSync, readdirSync } from "node:fs";
import { join as pathOf } from "node:path";
import test from "node:test";
import { buildMojo, join, limited, scratch } from "../support/build.mjs";
import { compileFolder, write } from "../support/program.mjs";

const rounds = 15;

export function pair(group) {
    const source = new URL("../../../tests/cost/" + group + ".ts", import.meta.resolve("@tsonic/host/build"));
    const folder = scratch("pair"),
        controls = pathOf("test/cost", group);
    cpSync(source, pathOf(folder, "main.ts"));
    for (const name of readdirSync(controls)) {
        if (name.endsWith(".mojo")) {
            cpSync(pathOf(controls, name), pathOf(folder, name));
        }
    }
    const functions = [];
    if (group === "waits") {
        cpSync(new URL("clock.ts", source), pathOf(folder, "clock.ts"));
        functions.push({ module: "clock", name: "tick", link: ["clock_turn", "", "tick"], looped: true });
    }
    return compileFolder(folder, { library: true, functions });
}

// The functions of a folder with their inputs, and the largest ratio of our time to that of Mojo written by hand. The last word is for one that gets the loop, and for one that gives a task. `text`
// is an input that both programs have as a text.
const groups = {
    basics: [
        ["chains", ["300000"], 1.1],
        ["calls", ["34"], 1.1],
        ["divisions", ["30000000", "3"], 1.1],
        ["series", ["30000000"], 1.1],
        ["texts", ["300000", "text"], 1.1],
    ],
    lists: [
        ["sieve", ["3000000 UInt32"], 1.1],
        ["matrix", ["160 UInt32"], 1.1],
        ["sorted", ["300000 UInt32"], 1.2],
        ["points", ["2000000"], 1.1],
        ["words", ["200000", "text"], 1.1],
        ["counted", ["1000000"], 1.1],
    ],
    growth: [
        ["localText", ["10000000", "ten"], 1.2],
        ["fieldText", ["10000000", "ten"], 1.2],
    ],
    operations: [
        ["methods", ["10000000", "37"], 1.1],
        ["captures", ["10000000", "37"], 1.1],
        ["joined", ["100000", "text"], 1.1],
        // The short cut checks the source of two positions for each slice. Its offset control retains neither.
        ["cuts", ["500000 UInt32", "text"], 1.5],
        // The limit uses checked positions. Report the raw offsets separately to expose the two retains and releases.
        ["largeCut", ["250000", "longText"], 1.1],
        ["compared", ["3000000 UInt32", "text"], 1.1],
        ["spelling", ["1000000"], 1.1],
        ["records", ["2000000"], 1.1],
        ["countedWords", ["300000 UInt32", "text"], 1.1],
        // OrderedMap maintains the gaps in its insertion order as well as the hash table.
        ["removals", ["200000"], 1.5],
        ["choices", ["50000000"], 1.1],
        ["optional", ["50000000"], 1.1],
        ["caught", ["2000000"], 1.1],
        ["owners", ["2000000", "37"], 1.1],
        ["labelledBreak", ["2000000", "37"], 1.1],
    ],
    // The five nested tasks run scheduler, cancellation and failure paths in addition to the hand frames.
    waits: [
        ["items", ["10000000"], 1.1, "loop"],
        ["nested", ["1000000"], 1.5, "task"],
        // Part 8 §6 records the three suspension costs separately. Check every sum and pending turn.
        ["asyncReady", ["100000"], null, "task", 0],
        ["asyncWaiting", ["100000"], null, "task", 98],
        ["bodyWaiting", ["100000"], null, "task", 65],
        ["delegated", ["100000"], 1.1, "loop", 0],
        ["tree", ["100000"], 1.1, "loop", 0],
        ["passed", ["100000"], 1.1, "loop", 0],
        ["stored", ["100000"], 1.1, "loop", 0],
        ["repeated", ["100000"], 1.1, "loop", 0],
    ],
};

// An input as Mojo cannot know it while it builds. A name behind the number is its type.
function given(input) {
    const [value, type = "Int32"] = input.split(" ");
    if (value === "longText") {
        return "longText";
    }
    if (value === "ten") {
        return 'String("0123456789")';
    }
    return value === "text" ? "text" : `${type}(external_call["tsonic_unknown", Int](${value}))`;
}

// Sum 1..99,999 with multiples of three removed. The first traversal in repeated also takes 50,000.
function checkSequence(name, turns) {
    if (turns === undefined) {
        return "";
    }
    const sum = name === "repeated" ? 4166633334 : 3333266667;
    return `
        if result != ${sum} or external_call["tsonic_pending_turns", Int]() - initial != ${turns}:
            raise Failure("wrong sum or clock turns for ${name}", "measure")`;
}

function measurement(functions) {
    const names = functions.map(([name]) => name),
        loops = functions.some(([, , , waits]) => waits);
    const part = ([name, inputs, , , turns], whose, callee, waits) => `
    best = UInt.max
    for _ in range(${rounds}):
        ${turns === undefined ? "" : 'var initial = external_call["tsonic_pending_turns", Int]()'}
        var before = external_call["tsonic_blocks_made", Int]()
        var start = perf_counter_ns()
        var result = ${waits === "task" ? "finish(" : ""}${callee}(${waits ? "loop, " : ""}${inputs.map(given).join(", ")})${waits === "task" ? ', loop, "measure")' : ""}
        best = min(best, UInt(perf_counter_ns() - start))${checkSequence(name, turns)}
        shown = String(external_call["tsonic_blocks_made", Int]() - before, " ", result)
    print("${name} ${whose}", best, shown)
`;
    const samples = functions
        .map(row => {
            const [name, , , waits, turns] = row;
            const clock = waits === "task" && turns !== undefined;
            return (
                part(row, "ours", name, waits) +
                part(row, "hand", "hand_" + name, clock ? "loop" : undefined) +
                (name === "largeCut" ? part(row, "raw", "offsets") : "")
            );
        })
        .join("");
    const timed = loops
        ? "    var loop = newloop()\n    try:" +
          samples.replaceAll("\n    ", "\n        ") +
          "    finally:\n        loop^.end()\n"
        : samples;
    return `from std.ffi import external_call
from std.time import perf_counter_ns
from tsonic_runtime.fault import Failure
${loops ? "from tsonic_frames import newloop\nfrom tsonic_runtime.frame import finish\n" : ""}from hand import ${names.map(name => name + " as hand_" + name).join(", ")}${names.includes("largeCut") ? ", offsets" : ""}
from tsonic_program.app.main import ${names.join(", ")}


def run() raises Failure:
    var text = String("a name of some length")
    ${names.includes("largeCut") ? 'var longText = String("abc{xyz}xy") * 100000' : ""}
    var best: UInt
    var shown = String("")
${timed}

def main() raises:
    try:
        run()
    except failure:
        raise Error(failure.text)
`;
}

for (const [group, functions] of Object.entries(groups)) {
    test("the cost of " + group + " against Mojo written by hand", context => {
        const output = pair(group),
            blocks = pathOf(scratch("blocks"), "blocks.o");
        assert.equal(limited("cc", ["-O2", "-c", "test/support/blocks.c", "-o", blocks]).code, 0);
        if (group === "growth") {
            const source = output.files.find(file => file.path.endsWith("/main.mojo")).text;
            assert.match(source, /output \+= piece/);
            assert.match(source, /this\.output \+= piece/);
            assert.doesNotMatch(source, /\bjoin\(/);
        }
        write(output.folder, "measure.mojo", measurement(functions));
        const program = buildMojo(join(output.folder, "measure.mojo"), [
            "-O3",
            "-I",
            output.folder,
            "-Xlinker",
            blocks,
        ]);
        const { code, out, errors } = limited(program, []);
        assert.equal(code, 0, out + errors);
        const found = new Map(
            out
                .trim()
                .split("\n")
                .map(line => line.split(" "))
                .map(([name, whose, time, made, result]) => [
                    name + " " + whose,
                    { time: Number(time), made: Number(made), result },
                ]),
        );
        const slow = [];
        for (const [name, , limit] of functions) {
            const ours = found.get(name + " ours"),
                hand = found.get(name + " hand"),
                ratio = ours.time / hand.time;
            context.diagnostic(
                name +
                    ": " +
                    (ours.time / 1e6).toFixed(2) +
                    " ms against " +
                    (hand.time / 1e6).toFixed(2) +
                    " ms, " +
                    ratio.toFixed(3) +
                    (limit === null ? " recorded" : " against limit " + limit) +
                    ", blocks " +
                    ours.made +
                    " against " +
                    hand.made,
            );
            assert.equal(ours.result, hand.result, name);
            const raw = found.get(name + " raw");
            if (raw) {
                assert.equal(ours.result, raw.result, name);
                assert.ok(raw.time > 0 && ours.made <= raw.made, name);
                context.diagnostic(
                    "largeCut against byte offsets without position ownership checks " +
                        (ours.time / raw.time).toFixed(3),
                );
            }
            const extra = name === "items" || name === "nested" || name === "passed" ? 1 : 0;
            if (limit !== null && (ratio > limit || ours.made > hand.made + extra)) {
                slow.push(name + " " + ratio.toFixed(2) + " " + ours.made + "/" + hand.made);
            }
        }
        assert.deepEqual(slow, []);
    });
}
