import { tags } from "./tags.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { dlopen } from "node:ffi";
import { Worker, isMainThread, workerData } from "node:worker_threads";
import { closeSync, fstatSync, mkdirSync, openSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { symbols, verify } from "../../../../tools/bridge/scripts/archive.mjs";
import { configuration } from "../../../../tools/bridge/scripts/configuration.mjs";
import { descriptorEntries, checkDescriptors } from "./descriptors.mjs";
import { fileEntries, directoryEntry, checkFiles, transferEntry, checkOpen } from "./files.mjs";
import { endpointEntries, checkEndpoints } from "./endpoints.mjs";
import { checkProcess, checkProcessState } from "./process.mjs";
import { checkTerminalState } from "./terminal-state.mjs";
import { checkReaders } from "./readers.mjs";
import { checkChannels, channelEntries } from "./channels.mjs";
import { checkWatch, watchEntries } from "./watch.mjs";
import { checkOS, osEntries } from "./os.mjs";
import { childEntries, checkChildren } from "./children.mjs";
import { checkNetwork, networkEntries } from "./loopback.mjs";
import { settings } from "../../../../tools/bridge/examples/outside/build.mjs";

const mac = process.platform === "darwin";
const system = mac ? "macos" : process.platform;
const extension = mac ? ".dylib" : ".so";
const span = ["buffer", "uint64"];
const call = (...args) => ({ return: "uint32", arguments: args });
const json = path => JSON.parse(readFileSync(path, "utf8"));

function library(directory, producer) {
    const project = json(join(directory, "tsonic.json"));
    const [location] = Object.values(project.archives);
    const archive = resolve(directory, location[system]);
    const shared = archive.slice(0, -2) + extension;
    const pkg = json(new URL(producer, import.meta.url));
    const scope = configuration({
        ...settings([system]),
        identity: pkg.name,
        version: pkg.version,
        instance: "project",
        consumerPackage: json(join(directory, "package.json")).name,
        provider: project.name,
    });
    const expected = symbols(archive, false, mac).sort();
    verify(shared, expected, true, mac);
    return { archive, shared, expected, names: scope.symbols };
}

function link(first, second, fresh) {
    mkdirSync(fresh);
    const output = resolve(fresh, "together" + extension);
    const args = mac
        ? ["-dynamiclib", "-Wl,-all_load", first.archive, second.archive]
        : [
              "-shared",
              "-Wl,-z,defs",
              "-Wl,--whole-archive",
              first.archive,
              second.archive,
              "-Wl,--no-whole-archive",
              "-lm",
              "-ldl",
              "-lpthread",
          ];
    execFileSync("cc", [...args, "-o", output], { timeout: 45000 });
    const combined = [...first.expected, ...second.expected].sort();
    assert.equal(new Set(combined).size, combined.length);
    verify(output, combined, true, mac);
    return output;
}

function open(file, names, entries, guarded = false) {
    const operations = entries.map(([module, name, args]) => [
        names.entry([...module.split("/"), name]),
        call(...args),
    ]);
    return dlopen(file, {
        ...Object.fromEntries(operations),
        [names.take]: call("uint64", "uint64", ...span),
        [names.release]: call("uint64", "uint64"),
        ...(guarded ? { [names.finish]: call("uint64", "uint64") } : {}),
    });
}

function claim(handle, names, ticket) {
    const slot = ticket.readBigUInt64LE(),
        turn = ticket.readBigUInt64LE(8),
        size = ticket.readBigUInt64LE(16);
    assert(size > 0n && size <= 1024n * 1024n);
    const output = Buffer.alloc(Number(size));
    const take = handle.functions[names.take];
    assert.equal(take(slot, turn, output, size), 0);
    assert.equal(take(slot, turn, output, size), 3);
    assert.equal(handle.functions[names.release](slot, turn), 3);
    return output;
}

function onWorker() {
    const { location, path } = workerData;
    const { names } = library(location, "../../../service/producer/package.json");
    using host = open(workerData.file, names, [
        ...descriptorEntries,
        ["process", "identityNumber", ["uint8", "uint8", ...span]],
    ]);
    const identity = host.functions[names.entry(["process", "identityNumber"])];
    const reply = Buffer.alloc(24);
    for (const [user, effective, value] of [
        [1, 0, process.getuid()],
        [1, 1, process.geteuid()],
        [0, 0, process.getgid()],
        [0, 1, process.getegid()],
    ]) {
        assert.equal(identity(user, effective, reply, 24n), 0);
        assert.equal(reply.readUInt32LE(), value);
    }
    checkDescriptors(host, names, ticket => claim(host, names, ticket), path);
}

async function anotherThread(file, path) {
    const worker = new Worker(new URL(import.meta.url), {
        workerData: { file, path, location: process.argv[2] },
    });
    const code = await new Promise((resolve, reject) => {
        worker.once("error", reject);
        worker.once("exit", resolve);
    });
    assert.equal(code, 0);
}

function clocks(now) {
    function reading(real) {
        const output = Buffer.alloc(24, 61);
        assert.equal(now(real, output, 24n), 0);
        assert.deepEqual(output.subarray(8), Buffer.alloc(16));
        return output.readBigInt64LE();
    }
    const start = BigInt(Date.now()) * 1000000n;
    const wall = reading(1);
    assert(wall >= start && wall <= BigInt(Date.now()) * 1000000n + 999999n);
    const before1 = process.hrtime.bigint();
    const first = reading(0);
    const after1 = process.hrtime.bigint();
    const before2 = process.hrtime.bigint();
    const second = reading(0);
    const after2 = process.hrtime.bigint();
    assert(second - first >= before2 - after1 && second - first <= after2 - before1);
}

function fileFields(stat) {
    const fd = openSync(new URL(import.meta.url), "r");
    try {
        const output = Buffer.alloc(64);
        assert.equal(stat(fd, output, 64n), 0);
        const host = fstatSync(fd, { bigint: true });
        const values = Array.from({ length: 8 }, (_, i) => output.readBigInt64LE(i * 8));
        const scale = 1000000000n;
        assert.deepEqual(values, [
            host.mode,
            host.size,
            host.mtimeNs / scale,
            host.mtimeNs % scale,
            host.dev,
            host.ino,
            host.atimeNs / scale,
            host.atimeNs % scale,
        ]);
    } finally {
        closeSync(fd);
    }
}

function terminal(read) {
    const present = tags("process/native", "terminal");
    const size = tags("process/native", "terminal", null, "size");
    const result = Buffer.alloc(24, 61);
    const fd = openSync(new URL(import.meta.url), "r");
    try {
        for (const descriptor of [-1, fd]) {
            result.fill(61);
            assert.equal(read(descriptor, result, 24n), 0);
            const absent = Buffer.alloc(24);
            absent.writeUInt32LE(present.none);
            assert.deepEqual(result, absent);
        }
    } finally {
        closeSync(fd);
    }
    const dimensions = process.env.TSONIC_TEST_TERMINAL;
    if (dimensions === undefined) {
        return;
    }
    assert.equal(process.stdin.isTTY, true);
    assert.match(dimensions, /^\d+x\d+$/);
    const [columns, rows] = dimensions.split("x").map(Number);
    const expected = Buffer.alloc(24);
    expected.writeUInt32LE(present.some);
    expected.writeUInt32LE(size.none, 4);
    if (columns && rows) {
        expected.writeUInt32LE(size.some, 4);
        expected.writeUInt16LE(columns, 8);
        expected.writeUInt16LE(rows, 10);
    }
    result.fill(61);
    assert.equal(read(0, result, 24n), 0);
    assert.deepEqual(result, expected);
}

function together(platform, outside, linked, path) {
    const first = platform.names,
        second = outside.names;
    using host = open(
        linked ?? platform.shared,
        first,
        [
            ["clock", "now", ["uint8", ...span]],
            ["descriptor", "statFile", ["int32", ...span]],
            ...descriptorEntries,
            ...(withFiles ? fileEntries : []),
            ...(withEndpoints ? endpointEntries : []),
            ...(withNetwork ? [...networkEntries, ...channelEntries] : []),
            ...(withWatch ? watchEntries : []),
            ...(withOS ? osEntries : []),
            ...(withChildren ? childEntries : []),
            ...(withProcess ? [transferEntry] : []),
            ...(withDirectory ? [directoryEntry] : []),
            ...(withTerminal ? [["process/native", "terminal", ["int32", ...span]]] : []),
        ],
        withNetwork,
    );
    using client = open(linked ?? outside.shared, second, [["items", "requireName", [...span, ...span]]]);
    const stat = host.functions[first.entry(["descriptor", "statFile"])];
    const requireName = client.functions[second.entry(["items", "requireName"])];
    clocks(host.functions[first.entry(["clock", "now"])]);
    fileFields(stat);
    checkDescriptors(host, first, ticket => claim(host, first, ticket), path);
    for (const order of [true, false]) {
        const failure = Buffer.alloc(64),
            text = Buffer.alloc(24);
        const input = Buffer.from("a\0猫");
        assert.equal(stat(-1, failure, 64n), 2);
        assert.equal(requireName(input, BigInt(input.length), text, 24n), 1);
        const readError = () => assert.equal(claim(host, first, failure).readInt32LE(8), 9);
        const readText = () => {
            const bytes = claim(client, second, text);
            assert.equal(bytes.readBigUInt64LE(), BigInt(input.length));
            assert.deepEqual(bytes.subarray(8), input);
        };
        for (const read of order ? [readError, readText] : [readText, readError]) {
            read();
        }
    }
    if (withProcess) {
        checkOpen(
            host.functions[first.entry(["bridge", "transfer", "open"])],
            ticket => claim(host, first, ticket),
            path + "-transfer",
        );
        checkProcess(linked ?? platform.shared, first);
    }
    if (withEndpoints) {
        checkEndpoints(host, first, ticket => claim(host, first, ticket), path + "-endpoint");
    }
    if (withOS) {
        checkOS(host, first, ticket => claim(host, first, ticket));
    }
    if (withChildren) {
        checkChildren(host, first, ticket => claim(host, first, ticket));
    }
    if (withWatch) {
        checkWatch(host, first, ticket => claim(host, first, ticket), path);
    }
    if (withNetwork) {
        checkNetwork(host, first, ticket => claim(host, first, ticket));
        checkChannels(host, first, ticket => claim(host, first, ticket));
    }
    if (withTerminal) {
        terminal(host.functions[first.entry(["process", "native", "terminal"])]);
    }
    if (withMode) {
        checkTerminalState(linked ?? platform.shared, first);
    }
    if (withState) {
        checkProcessState(linked ?? platform.shared, first);
    }
    if (withFiles) {
        checkFiles(host, first, ticket => claim(host, first, ticket), path + "-files", withDirectory);
    }
}

const flags = process.argv.slice(5);
const withDirectory = flags.includes("--with-directory");
const withFiles = flags.includes("--with-files") || withDirectory;
const withTerminal = flags.includes("--with-terminal");
const withMode = flags.includes("--with-mode");
const withState = flags.includes("--with-state");
const withWorker = flags.includes("--with-worker");
const withProcess = flags.includes("--with-process");
const withWatch = flags.includes("--with-watch");
const withChildren = flags.includes("--with-children");
const withNetwork = flags.includes("--with-network") || withWatch || withChildren;
const withOS = flags.includes("--with-os");
const withEndpoints = flags.includes("--with-endpoints") || withNetwork;
const options = [
    "--with-files",
    "--with-directory",
    "--with-terminal",
    "--with-process",
    "--with-endpoints",
    "--with-network",
];
options.push("--with-watch", "--with-os", "--with-children", "--with-mode", "--with-worker", "--with-state");
if (!isMainThread) {
    onWorker();
} else {
    await run();
}

async function run() {
    if (process.argv.length < 5 || flags.some(name => !options.includes(name))) {
        throw Error(
            "Usage: node together.mjs SERVICE OUTSIDE NEW_DIRECTORY " + options.map(flag => "[" + flag + "]").join(" "),
        );
    }
    const platform = library(process.argv[2], "../../../service/producer/package.json");
    if (withOS) {
        assert(!platform.expected.includes(platform.names.entry(["os", "targetArchitecture"])));
    }
    if (withEndpoints) {
        checkReaders(process.argv[2], withNetwork);
    }
    const outside = library(process.argv[3], "../../../../tools/bridge/examples/outside/package.json");
    const linked = link(platform, outside, process.argv[4]);
    const problems = [];
    for (const [file, label] of [
        [linked, "static"],
        [null, "dynamic"],
    ]) {
        try {
            together(platform, outside, file, join(process.argv[4], label + "-file"));
            if (withWorker) {
                await anotherThread(file ?? platform.shared, join(process.argv[4], label + "-worker"));
            }
        } catch (error) {
            problems.push(new Error(label + " failed", { cause: error }));
        }
    }
    if (problems.length) {
        throw new AggregateError(problems, "Platform contracts failed");
    }
    console.log("Both archives and both companions passed on", system, process.arch);
}
