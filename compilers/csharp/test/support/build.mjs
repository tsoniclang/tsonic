import { inspectOutput } from "../architecture/managed.mjs";
import { direct } from "./direct.mjs";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { application } from "./project.mjs";

const runtime = process.env.TSONIC_CSHARP_RUNTIME ?? resolve("runtime");
const caller = new URL("Caller.cs", import.meta.url);
const frames = new URL("CaseFrames.cs", import.meta.url);
const provider = readFileSync(new URL("CaseProvider.cs", import.meta.url), "utf8");
const profile = out =>
    [...out.runtime].sort().join("/") + (out.files.some(f => f.path === "generated/Messages.cs") ? ":messages" : "");

// Share only identical runtime closures. Each case has a child namespace.
// Rewrite generated declarations and qualifications, never source literals.
function scoped(text, space, local = space, namespaces = new Set()) {
    const scopes = /"(?:[^"\\]|\\.)*"|(?:namespace |global::)([\p{L}\p{N}_@.]+)/gu;
    return text.replace(scopes, (token, kind) => {
        if (!kind) {
            return token;
        }
        const prefix = token.startsWith("namespace ") ? "namespace " : "global::";
        const provider = kind.match(/^@?Tsonic\.@?(Runtime|Generated)\b/);
        if (provider) {
            return prefix + (provider[1] === "Generated" ? local : space) + kind.slice(provider[0].length);
        }
        let stem = kind;
        while (stem) {
            if (namespaces.has(stem)) {
                return prefix + local + "." + kind;
            }
            const dot = stem.lastIndexOf(".");
            if (dot < 0) {
                break;
            }
            stem = stem.slice(0, dot);
        }
        return token;
    });
}

function stage(cwd, row, space) {
    const local = space + ".C" + row.id;
    const owner = name => local + "." + name;
    const out = row.output;
    const namespaces = new Set(
        out.files.flatMap(file => [...file.text.matchAll(/^namespace ([\p{L}\p{N}_@.]+)/gmu)].map(match => match[1])),
    );
    const folder = join(cwd, "C" + row.id);
    mkdirSync(folder);
    for (const file of out.files) {
        inspectOutput(file.path, file.text);
        if (file.path === "generated/Messages.cs") {
            continue;
        }
        if (
            !file.path.startsWith("generated/") ||
            !file.path.endsWith(".cs") ||
            file.path.split("/").some(part => !part || part === "." || part === ".." || /[\\:\0]/.test(part))
        ) {
            throw Error(file.path);
        }
        const source = scoped(file.text, space, local, namespaces);
        const destination = join(folder, file.path.slice("generated/".length));
        mkdirSync(dirname(destination), { recursive: true });
        writeFileSync(destination, source);
    }
    if (out.files.some(file => file.text.includes("@CaseProvider."))) {
        writeFileSync(join(folder, "CaseProvider.cs"), scoped(provider, space, local));
    }
    const inputs = row.calls.map(call => {
        const entries = out.exports.filter(
            e => e.name === call.call && (call.instance === undefined || e.instance === call.instance),
        );
        if (entries.length !== 1) {
            throw Error("Ambiguous entry " + row.name);
        }
        const entry = entries[0];
        return {
            owner: owner(entry.owner),
            name: entry.method,
            executor: entry.executor !== "",
            args: call.with ?? [],
        };
    });
    const request = { inputs };
    writeFileSync(join(folder, "calls.json"), JSON.stringify(request));
    return { id: row.id, thread: row.thread, ...request };
}

function runtimeFiles(cwd, out, space) {
    const folder = join(cwd, space);
    mkdirSync(folder);
    for (const path of new Set(out.runtime)) {
        if (!/^[\w./-]+\.cs$/.test(path) || path.includes("..") || path.startsWith("/")) {
            throw Error(path);
        }
        const source = readFileSync(join(runtime, path), "utf8");
        const code = scoped(source, space);
        writeFileSync(join(folder, path.replaceAll("/", "_")), code);
    }
    const messages = out.files.find(f => f.path === "generated/Messages.cs");
    if (messages) {
        writeFileSync(join(folder, "Messages.cs"), scoped(messages.text, space));
    }
}

function execute(cwd, args, seconds, command = "dotnet") {
    const result = spawnSync(command, args, {
        cwd,
        encoding: "utf8",
        timeout: seconds * 1000,
        maxBuffer: 48 * 1024 * 1024,
    });
    const log = (result.stdout ?? "") + (result.stderr ?? "") + (result.error?.message ?? "");
    writeFileSync(join(cwd, ["build", "publish"].includes(args[0]) ? "build.log" : "run.log"), log);
    if (result.status === 0 && !result.error) {
        return null;
    }
    const reason = result.signal
        ? "signal " + result.signal
        : result.status === null
          ? "could not run"
          : "exit " + result.status;
    return reason + "\n" + log;
}

function batch(rows, results, generated) {
    const aot = generated && process.env.TSONIC_CSHARP_AOT === "1";
    const cwd = mkdtempSync(resolve(".temp/join-"));
    application(cwd);
    const programs = [];
    const profiles = new Map();
    for (const row of rows) {
        const key = profile(row.output);
        if (!profiles.has(key)) {
            const space = "R" + profiles.size;
            profiles.set(key, space);
            runtimeFiles(cwd, row.output, space);
        }
        row.space = profiles.get(key);
        programs.push(stage(cwd, row, row.space));
    }
    writeFileSync(join(cwd, "CaseFrames.cs"), readFileSync(frames));
    writeFileSync(join(cwd, "Caller.cs"), generated ? direct(programs) : readFileSync(caller));
    writeFileSync(join(cwd, "cases.json"), JSON.stringify(rows.map(({ id, name, space }) => ({ id, name, space }))));
    const log = aot
        ? execute(
              cwd,
              [
                  "publish",
                  "Example.csproj",
                  "-c",
                  "Release",
                  "-m:1",
                  "-o",
                  "native",
                  "-p:PublishAot=true",
                  "-p:AllowUnsafeBlocks=false",
                  "-p:IlcSingleThreaded=true",
                  "--nologo",
                  "-clp:ErrorsOnly",
              ],
              900,
          )
        : execute(
              cwd,
              ["build", "Example.csproj", "-m:1", "-p:AllowUnsafeBlocks=false", "--nologo", "-clp:ErrorsOnly"],
              generated ? 600 : 160,
          );
    if (log !== null) {
        const errors = new Map();
        for (const line of log.split("\n")) {
            const m = line.match(/\/([RC]\d+)\/[^/]+\.cs\(\d+,\d+\): error (CS\d+): (.*?) \[/);
            if (m && !errors.has(m[1])) {
                errors.set(m[1], m[2] + " " + m[3]);
            }
        }
        if (!errors.size) {
            throw Error(cwd + " " + log.slice(0, 600));
        }
        const rest = [];
        for (const row of rows) {
            const error = errors.get("C" + row.id) ?? errors.get(row.space);
            if (error) {
                results.set(row.id, { cwd, error });
            } else {
                rest.push(row);
            }
        }
        if (rest.length === rows.length) {
            throw Error("Unattributed errors " + cwd);
        }
        if (rest.length) {
            batch(rest, results, generated);
        }
        return;
    }
    const todo = rows.filter(row => row.calls.length);
    for (const row of rows) {
        if (!row.calls.length) {
            results.set(row.id, { cwd, answers: [] });
        }
    }
    while (todo.length) {
        const args = todo.map(row => "C" + row.id);
        const error = aot
            ? execute(cwd, args, 180, join(cwd, "native/Example"))
            : execute(cwd, ["bin/Debug/net11.0/Example.dll", ...args], generated ? 180 : 60);
        // The process can fail after writing its final answer. Keep the
        // observations for diagnosis, but fail that invocation independently.
        const failure = error === null ? undefined : args.join(",") + ": " + error.slice(0, 500);
        while (todo.length) {
            const row = todo.shift();
            try {
                const answers = JSON.parse(readFileSync(join(cwd, "C" + row.id, "answers.json"), "utf8"));
                results.set(row.id, { cwd, answers, error: failure });
            } catch {
                results.set(row.id, { cwd, error: failure ?? "missing answers" });
                break;
            }
        }
    }
}

export function joined(rows, report, generated = false) {
    mkdirSync(".temp", { recursive: true });
    const results = new Map();
    const ordered = rows.toSorted((a, b) => profile(a.output).localeCompare(profile(b.output)));
    let first = 0;
    while (first < ordered.length) {
        const keys = new Set();
        let last = first;
        while (last < ordered.length && last - first < 320 && keys.add(profile(ordered[last].output)).size <= 24) {
            last++;
        }
        const group = ordered.slice(first, last);
        batch(group, results, generated);
        for (const row of group) {
            report(row, results.get(row.id));
        }
        first = last;
    }
    return results;
}
