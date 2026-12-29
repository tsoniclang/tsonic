import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { cpus } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
import { library, prepare } from "./prepare.mjs";
import { server } from "../network/exchange.mjs";

const standard = { js: 1.1, mojo: 1.1 };
const groups = {
    node: {
        whole: standard,
        stream: { js: 1.1, mojo: 1.5 }, // Mojo awaits each file operation on the worker pool.
        walk: standard,
        buffer: standard,
        url: { js: 1.5, mojo: 1.5 }, // Check Node strings or retain a complete, normalized URL on Mojo.
        path: standard,
        hash: standard,
        hmac: standard,
        gzip: standard,
        // Hold a shared snapshot through delivery, even if a listener removes others or drops the emitter.
        events: { js: 1.6, mojo: 1.1 },
    },
    http: {
        small: { js: 1.5, mojo: 1.1 }, // Check stream state and await each response's completion.
        large: standard,
    },
    web: {
        encode: standard,
        decode: standard,
    },
    memory: {
        unfilled: { js: 1.1, mojo: 1.5 }, // Loop placement affects the same byte instructions on Mojo. See libs/packages/memory/design/LLD.md.
        fixed: standard,
        // Wrap each checksum addition to uint32. The Node controls add Numbers.
        words: { js: 1.5, mojo: 1.1 },
        zeroed: { js: 1.5, mojo: 1.1 },
    },
    pointers: { arena: { mojo: 1.1 } },
    json: {
        // JSON.parse loses duplicate names and number spellings. The json-c class control
        // reads only the expected fields. Both typed readers validate the entire document.
        parseClass: { js: 3, mojo: 1.5 },
        writeClass: standard,
        parseList: { js: 3, mojo: 1.1 },
        writeList: { js: 1.5, mojo: 1.1 }, // Track depth, field order and error path per element.
    },
};

function command(pair, hand, name) {
    if (pair.target === "mojo") {
        return [join(pair.folder, hand ? "hand" : "app"), name];
    }
    if (!hand) {
        return [process.execPath, "out/js/start.mjs"];
    }
    const file = join(library(pair.group, "js"), "test/cost", pair.group + ".mjs");
    return pair.group === "http" ? [process.execPath, file] : [process.execPath, import.meta.filename, "hand", file];
}

async function participant(pair, hand, name) {
    const [program, ...args] = command(pair, hand, name);
    const child = spawn(program, args, {
        cwd: pair.folder,
        env: { ...process.env, CASE: name },
        stdio: ["pipe", "pipe", "inherit"],
        timeout: 120_000,
    });
    const ended = new Promise((resolve, reject) => {
        child.once("error", reject);
        child.once("exit", (code, signal) => resolve({ code, signal }));
    });
    const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
    const receive = async () => {
        const result = await lines.next();
        assert(!result.done, "Premature end from " + program);
        return result.value;
    };
    const close = async () => {
        child.stdin.end();
        assert.deepEqual(await ended, { code: 0, signal: null });
    };
    if (pair.group === "http") {
        return server(Number(await receive()), close);
    }
    return {
        close,
        async sample() {
            child.stdin.write("x");
            const line = await receive();
            assert.match(line, /^[0-9]+ [0-9]+$/);
            const [ns, result] = line.split(" ").map(Number);
            assert(ns > 0);
            return { ns, result };
        },
    };
}

const rounds = 15;

function best(ns) {
    return Math.min(...ns) / 1e6;
}

async function measure(pair, name) {
    const a = await participant(pair, false, name);
    const b = await participant(pair, true, name);
    const samples = [[], []];
    try {
        for (let round = -2; round < rounds; round++) {
            const order = round % 2 === 0 ? [a, b] : [b, a];
            const first = await order[0].sample(name);
            const second = await order[1].sample(name);
            assert.equal(first.result, second.result, name);
            if (name === "whole" || name === "stream") {
                const source = readFileSync(join(pair.folder, "data"));
                for (const out of ["generated", "written"]) {
                    assert.deepEqual(readFileSync(join(pair.folder, out)), source);
                }
            }
            if (round >= 0) {
                samples[order[0] === a ? 0 : 1].push(first.ns);
                samples[order[1] === a ? 0 : 1].push(second.ns);
            }
        }
    } finally {
        await Promise.all([a.close(), b.close()]);
    }
    const [tsonic, hand] = samples.map(best);
    const ratio = tsonic / hand;
    const limit = groups[pair.group][name][pair.target];
    const status = ratio <= limit ? "ok" : "defect";
    console.log(JSON.stringify({ name, target: pair.target, tsonic, hand, ratio, limit, status, samples }));
    if (status === "defect") {
        process.exitCode = 1;
    }
}

async function run(mode, target, root, selection) {
    assert(["build", "measure"].includes(mode) && ["js", "mojo"].includes(target));
    const cases = group => Object.keys(groups[group]).filter(name => Object.hasOwn(groups[group][name], target));
    const supported = Object.keys(groups).filter(group => cases(group).length);
    const all = selection.length ? selection : supported;
    console.log(JSON.stringify({ mode, target, node: process.version, cpu: cpus()[0].model, rounds, units: "ms" }));
    for (const text of all) {
        const [group, only] = text.split(":");
        assert(supported.includes(group) && (!only || cases(group).includes(only)), text);
        const folder = resolve(root, group);
        if (mode === "build") {
            await prepare(folder, group, target);
        } else {
            for (const name of only ? [only] : cases(group)) {
                await measure({ target, group, folder }, name);
            }
        }
    }
}

if (process.argv[2] === "hand") {
    const { bench } = await import(pathToFileURL(process.argv[3]));
    for await (const word of process.stdin) {
        assert.equal(word.toString(), "x");
        const [ns, result] = await bench(process.env.CASE);
        console.log(String(ns), result);
    }
} else {
    const [, , mode, target, root, ...groups] = process.argv;
    await run(mode, target, root, groups);
}
