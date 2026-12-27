import { spawn } from "node:child_process";

// Runs Node in a folder. `status` is null if a signal ended the process, which the time limit does too.
export function node(folder, words, environment = {}, limit = 15_000) {
    return new Promise((resolve, reject) => {
        const child = spawn(process.execPath, words, {
            cwd: folder, timeout: limit, killSignal: "SIGKILL", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...environment },
        });
        const texts = { output: "", error: "" };
        for (const [stream, name] of [[child.stdout, "output"], [child.stderr, "error"]]) {
            stream.setEncoding("utf8").on("data", text => { texts[name] += text; });
        }
        child.once("error", reject);
        child.once("close", status => resolve({ status, ...texts }));
    });
}

// A diagnostic begins with its place and its code. A path alone is no place. The lines that belong to it are indented.
const line = /^(?:(?<place>\S+:\d+:\d+|\S+@\d+) |\S+\.\w+ | )?(?<code>[A-Z]+(?:_[A-Z]+|\d+))(?: |$)/;

// The diagnostics in an error output, or null if it contains anything else.
export function diagnostics(text) {
    const rows = [];
    for (const part of text.trimEnd().split("\n")) {
        const found = part.match(line)?.groups;
        if (found) rows.push({ code: found.code, place: found.place ?? null });
        else if (rows.length === 0 || !part.startsWith("  ")) return null;
    }
    return rows;
}

// The dimension of the limit that an error output reports, or null.
export function dimension(text) { return text.match(/^The \S+ for (\S+) /)?.[1] ?? null; }

// The line of an error output that names an error. The others have paths and positions in the output.
export function named(text) { return text.match(/^\S*Error\b.*$/m)?.[0] ?? null; }
