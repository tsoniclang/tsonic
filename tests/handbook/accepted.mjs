// One project with every example that must compile: one build, and the runs of the program.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { isStarted, writeCallers } from "./callers.mjs";
import { install, standard } from "./packages.mjs";
import { inLanes, run } from "./process.mjs";
import { ownerOf, pageLine, takeOut, writeShared } from "./tree.mjs";

const mostRepeats = 5;

// The examples that a failure names, each with its lines of the report.
export function named(text, examples, ownerOfLine) {
    const found = new Map();
    let last = null;
    for (const line of text.split("\n")) {
        const place = /(?:^|[\s(/])(src\/[\w./-]+?\.\w+)(?::(\d+)|\((\d+))/.exec(line);
        if (place === null) {
            if (last !== null && /^\s/.test(line)) {
                found.get(last).push(line);
            } else {
                last = null;
            }
            continue;
        }
        const [, path, first, second] = place,
            row = first ?? second;
        const owner = ownerOf(path, examples);
        const example = owner?.example ?? ownerOfLine(path, row);
        if (!example) {
            last = null;
            continue;
        }
        const where = owner ? `${example.page}:${pageLine(example, owner.file, row)}: ` : "";
        found.set(example, [...(found.get(example) ?? []), where + line]);
        last = example;
    }
    return found;
}

// Repeats the command and the platform build until both succeed. Gives the examples in the program and its start.
async function built(project, examples, { name, target, command, fail }) {
    let left = examples;
    for (let repeat = 0; repeat <= mostRepeats && left.length; repeat += 1) {
        const ownerOfLine = writeCallers(project, left);
        const checked = await run(project, [...command, "build", "--diagnostics", "100000"], { minutes: 10 });
        const build = checked.status === 0 ? target.build(checked.output) : null;
        const made = build === null ? checked : await run(project, build, { minutes: 30 });
        if (made.status === 0) {
            return { left, start: target.start(checked.output) };
        }
        writeFileSync(join(project, `failure-${repeat + 1}.txt`), made.text);
        const wrong = named(made.text, left, ownerOfLine);
        if (!wrong.size) {
            fail(null, `The ${name} build of the accepted examples failed and names none of them.\n${made.text}`);
            return null;
        }
        for (const [example, lines] of wrong) {
            fail(example, lines.join("\n"));
            takeOut(project, example);
        }
        left = left.filter(example => !wrong.has(example));
    }
    if (left.length) {
        fail(null, `The ${name} build still fails after ${mostRepeats} repeats. ${left.length} examples were not run.`);
    }
    return null;
}

// The output of each example that was started.
export function outputs(text) {
    const found = new Map();
    let last = null;
    for (const line of text.split(/(?<=\n)/)) {
        const mark = /^@example (\d+)\n$/.exec(line);
        if (mark) {
            last = Number(mark[1]);
            found.set(last, "");
        } else if (last !== null) {
            found.set(last, found.get(last) + line);
        }
    }
    return found;
}

// All calls in one process. After an early end the ones behind the last started example run in a new process.
async function runCalls(project, start, examples, fail) {
    let left = examples;
    while (left.length) {
        const ran = await run(project, [...start, ...left.map(({ number }) => String(number))], { minutes: 5 });
        const found = outputs(ran.output);
        for (const example of left.filter(({ number }) => found.has(number))) {
            const failed = /^@failed (.*)$/ms.exec(found.get(example.number));
            if (failed) {
                fail(example, failed[1].trimEnd());
            }
        }
        if (ran.status === 0) {
            return;
        }
        const last = left.findIndex(({ number }) => number === [...found.keys()].at(-1));
        fail(left[last] ?? null, `The program ended early with ${ran.status}.\n${ran.text.slice(-2000)}`);
        left = last === -1 ? [] : left.slice(last + 1);
    }
}

async function runProgram(project, start, example, fail) {
    const ran = await run(project, [...start, String(example.number)]);
    const output = outputs(ran.output).get(example.number);
    if (ran.status !== 0) {
        fail(example, `The program ended with ${ran.status}.\n${ran.text.slice(-2000)}`);
    } else if (output !== example.expects.output) {
        fail(example, `Printed ${JSON.stringify(output)}, expected ${JSON.stringify(example.expects.output)}`);
    }
}

export function writeAccepted(project, examples) {
    examples.forEach(example => writeShared(project, example));
}

export async function checkAccepted(project, examples, context) {
    const { name, target, libraries, fail } = context;
    install(project, libraries, target.wrapper);
    const settings = { main: "src/main.ts", targets: [name], ...standard };
    writeFileSync(join(project, "tsonic.json"), JSON.stringify(settings, null, 4));
    await target.setup(project, "out/" + name, libraries);
    const program = await built(project, examples, context);
    if (program === null) {
        return;
    }
    const started = Object.groupBy(program.left.filter(isStarted), ({ expects }) => expects.kind);
    await runCalls(project, program.start, started.call ?? [], fail);
    await inLanes(target.lanes, started.prints ?? [], row => runProgram(project, program.start, row, fail));
}
