import { spawn } from "node:child_process";

// Runs Node in a folder. `status` is null if a signal ended the process, which the time limit does too.
export function node(folder, words, environment = {}, limit = 15_000) {
    return new Promise((resolve, reject) => {
        const child = spawn(process.execPath, words, {
            cwd: folder,
            timeout: limit,
            killSignal: "SIGKILL",
            stdio: ["ignore", "pipe", "pipe"],
            env: { ...process.env, ...environment },
        });
        const texts = { output: "", error: "" };
        for (const [stream, name] of [
            [child.stdout, "output"],
            [child.stderr, "error"],
        ]) {
            stream.setEncoding("utf8").on("data", text => {
                texts[name] += text;
            });
        }
        child.once("error", reject);
        child.once("close", status => resolve({ status, ...texts }));
    });
}

// Match the lines of command/output/report.ts. Only the final line terminator is optional.
const lines = text => text.replace(/\n$/, "").split("\n");
const heading = /^(?:(?<place>\S+:\d+:\d+|\S+@\d+) |\S+\.\w+ |The project | )?(?<code>[A-Z]+(?:_[A-Z]+\d*|\d+)) .+$/;
const budget = /^The (?:budget|capacity) for (\w+) is exceeded during [^:\n]+: \d+ used, \d+ requested, \d+ allowed\.$/;

// An excerpt follows one specific site. Leave incomplete excerpts unconsumed so the caller rejects them.
function excerpt(parts, at, indent) {
    if (
        !/^in the text of this `code`, at \d+:$/.test(parts[at]?.slice(indent.length)) ||
        !parts[at].startsWith(indent)
    ) {
        return at;
    }
    const prefix = indent + "| ";
    if (!parts[at + 1]?.startsWith(prefix) || !parts[at + 2]?.startsWith(prefix)) {
        return at;
    }
    return /^ *\^+$/.test(parts[at + 2].slice(prefix.length)) ? at + 3 : at;
}

export function diagnostics(text) {
    const parts = lines(text),
        rows = [];
    for (let i = 0; i < parts.length;) {
        const found = parts[i++].match(heading)?.groups;
        if (!found) {
            return null;
        }
        rows.push({ code: found.code, place: found.place ?? null });
        i = excerpt(parts, i, "  ");
        while (/^  related \S+$/.test(parts[i])) {
            i = excerpt(parts, i + 1, "    ");
        }
        while (/^  (?:… and \d+ more|\S.* · \S+)$/.test(parts[i])) {
            i += 1;
        }
    }
    return rows;
}

export function dimension(text) {
    const parts = lines(text),
        found = parts[0].match(budget);
    if (!found) {
        return null;
    }
    for (let i = 1; i < parts.length;) {
        if (!/^  at \S+(?:, \d+ times)?$/.test(parts[i])) {
            return null;
        }
        i = excerpt(parts, i + 1, "    ");
    }
    return found[1];
}

// The line of an error output that names an error. The others have paths and positions in the output.
export function named(text) {
    return text.match(/^\S*Error\b.*$/m)?.[0] ?? null;
}
