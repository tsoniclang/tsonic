#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { executable, installed, machine, run, runtimeFor, targets } from "./program.mjs";
import { configured } from "./settings.mjs";

const help = `Usage: tsonic new [target] [--library NAME]
       tsonic help <target>
       tsonic check [target] [--test] [--diagnostics COUNT]
       tsonic build [target] [--test] [--diagnostics COUNT]
       tsonic --help | --version`;

function usage(message) {
    throw Object.assign(new Error(message), { status: 2 });
}

function backend(key) {
    return installed(process.cwd(), targets.get(key));
}

function select(args) {
    if (args[0] === "help") {
        if (args.length !== 2 || !targets.has(args[1])) {
            usage("Use tsonic help <target>.");
        }
        return args.splice(1, 1);
    }
    const names = configured();
    if (args[0] !== "new") {
        if (!names) {
            usage("No tsonic.json in the working folder.");
        }
        if (args.length === 1 || args[1].startsWith("-")) {
            return names;
        }
        const [target] = args.splice(1, 1);
        if (!names.includes(target)) {
            const message = `tsonic ${args[0]} ${target}: SET03 Unknown target ${target}. Configured targets: ${names.join(", ")}.`;
            throw Object.assign(new Error(message), { status: 1 });
        }
        if (args.length > 1 && !args[1].startsWith("-")) {
            usage("Select one target.");
        }
        return [target];
    }
    if (args.length > 1 && !args[1].startsWith("-")) {
        const [target] = args.splice(1, 1);
        if (!targets.has(target)) {
            usage("Unknown target " + target + ".");
        }
        if (names && !names.includes(target)) {
            usage("Target " + target + " is absent from tsonic.json.");
        }
        return [target];
    }
    const choices = names ?? [...targets.keys()].filter(backend);
    if (choices.length !== 1) {
        usage("Choose a target with tsonic new <target>.");
    }
    return choices;
}

async function main(args) {
    if (args.length === 1 && args[0] === "--help") {
        return console.log(help);
    }
    if (args.length === 1 && args[0] === "--version") {
        const data = JSON.parse(readFileSync(new URL("package.json", import.meta.url), "utf8"));
        return console.log("tsonic " + data.version);
    }
    if (!["new", "help", "check", "build"].includes(args[0])) {
        usage(help);
    }
    const keys = select(args),
        host = machine();
    const shared = new Map();
    let common;
    const paths = keys.map(key => {
        const located = backend(key);
        if (!located) {
            const name = targets.get(key);
            throw new Error("Target " + key + " requires " + name + ". Run npm install --save-dev " + name + ".");
        }
        const path = executable(located, host);
        common = runtimeFor(located, key, common, shared);
        return path;
    });
    await run(paths, args);
}

try {
    await main(process.argv.slice(2));
} catch (error) {
    console.error(error.message);
    process.exitCode = error.status ?? 3;
}
