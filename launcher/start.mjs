#!/usr/bin/env node
// `tsonic js build` starts `tsonic-js build`. Nothing here knows what a target does.
import { spawn } from "node:child_process";
import { constants } from "node:os";
import { find, isTarget, startOf } from "./program.mjs";

const help = `Usage: tsonic TARGET ...

Starts the compiler of a target. For example, "tsonic js build" starts "tsonic-js build".
The program is taken from node_modules/.bin of the project, or from the search path.
`;
const install = { js: "Install it in the project with: npm install --save-dev @tsonic/javascript\n" };

function refuse(text) {
    process.stderr.write(text);
    process.exitCode = 2;
}

function start({ file, words, options }) {
    const child = spawn(file, words, { ...options, stdio: "inherit" });
    // The program decides what a signal means. This one waits until it has ended.
    for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => child.kill(signal));
    child.on("error", error => refuse(`tsonic: ${file} cannot be started: ${error.message}\n`));
    child.on("exit", (code, signal) => {
        if (signal === null) return void (process.exitCode = code);
        process.removeAllListeners(signal);
        // If the signal does not end this process, the code says which one it was, as in a shell.
        process.exitCode = 128 + constants.signals[signal];
        process.kill(process.pid, signal);
    });
}

const [target, ...words] = process.argv.slice(2);
if (target === "--help" && words.length === 0) {
    process.stdout.write(help);
} else if (target === undefined || !isTarget(target)) {
    refuse(help);
} else {
    const program = "tsonic-" + target, { platform, env } = process;
    const path = find(program, { platform, folder: process.cwd(), path: env.PATH });
    if (path === null) {
        refuse(`tsonic: there is no program ${program} in node_modules/.bin or in the search path.\n${Object.hasOwn(install, target) ? install[target] : "\n" + help}`);
    } else {
        const found = startOf(path, words, { platform, shell: env.ComSpec });
        if (found === null) refuse("tsonic: an argument has a line break, which Windows cannot pass to " + path + "\n");
        else start(found);
    }
}
