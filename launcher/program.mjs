// Where the program of a target is, and how a system is told to start it.
import { accessSync, constants, statSync } from "node:fs";
import { posix, win32 } from "node:path";

function startable(path, windows) {
    try {
        // Windows has no right to execute. There the ending of the name decides.
        if (!windows) accessSync(path, constants.X_OK);
        return statSync(path).isFile();
    } catch {
        return false;
    }
}

export const isTarget = word => /^[a-z][a-z0-9-]*$/.test(word);

// The places of a program in the order in which they are tried: node_modules/.bin from this folder upwards, then the search path.
export function placesOf(program, { platform, folder, path = "" }) {
    const windows = platform === "win32", { dirname, join, delimiter } = windows ? win32 : posix, folders = [];
    for (let at = folder; ; at = dirname(at)) {
        folders.push(join(at, "node_modules", ".bin"));
        if (dirname(at) === at) break;
    }
    // An empty part of the search path would be the current folder.
    folders.push(...path.split(delimiter).filter(part => part !== ""));
    return folders.flatMap(place => (windows ? [".exe", ".cmd"] : [""]).map(ending => join(place, program + ending)));
}

export function find(program, system) {
    return placesOf(program, system).find(path => startable(path, system.platform === "win32")) ?? null;
}

// An argument as a program for Windows reads it: in quotes, a quote with `\` before it, and each `\` before a quote doubled.
const quoted = word => `"${word.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, "$1$1")}"`;
// `^` takes the meaning of the next character away. With a `^` before each quote too, `cmd.exe` never sees a text in quotes.
const guarded = text => text.replace(/[()\][%!^"`<>&|;, *?]/g, "^$&");

// What `spawn` gets: a file, its arguments, and options. Null if an argument cannot be passed.
export function startOf(path, words, { platform, shell = "cmd.exe" }) {
    if (platform !== "win32" || !path.endsWith(".cmd")) return { file: path, words, options: {} };
    if (words.some(word => /[\r\n]/.test(word))) return null;
    // The file of commands puts its arguments into a line of its own, which is read again.
    const line = [guarded(path), ...words.map(word => guarded(guarded(quoted(word))))].join(" ");
    return { file: shell, words: ["/d", "/s", "/c", `"${line}"`], options: { windowsVerbatimArguments: true } };
}
