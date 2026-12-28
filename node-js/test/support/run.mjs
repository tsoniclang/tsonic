// Builds each case of contract/ as a package that has this library installed, runs it, and compares the output.
//   node test/support/run.mjs [PART…]
// TSONIC_JS is the start file of another tsonic-js. Without it the installed command is used.
import { processCases } from "../platform/process.mjs";
import { osCase } from "../platform/os.mjs";
import { pathCase, suffixCase } from "../platform/paths.mjs";
import { withDns } from "../network/dns.mjs";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, copyFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../.."), parts = process.argv.slice(2);
const platform = parts[0] === "--platform";
if (platform) parts.shift();
// Both runners launch Node fixtures with this executable, including a native program as their parent.
process.env.TSONIC_TEST_NODE = process.execPath;
const provider = resolve(process.env.TSONIC_PROVIDER ?? root);
const cases = platform ? join(provider, "test/platform") : join(root, "contract/cases");
const { name: library } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const compiler = process.env.TSONIC_JS === undefined ? ["tsonic", "build", "js"] : [process.execPath, resolve(process.env.TSONIC_JS), "build"];
const inventory = readdirSync(cases, { recursive: true }).filter(name => name.endsWith(".ts")).sort();

const generatedPaths = ["path/many.ts", "path/windows.ts"];
const os = "os/platform.ts";
const units = ["path/units.ts", "path/units-windows.ts"];
if (platform) inventory.push(...units);
else inventory.push(...generatedPaths, os, ...processCases.keys());
if (new Set(inventory).size !== inventory.length) throw new Error("Duplicate client name");
for (const part of parts) if (!inventory.some(name => name.includes(part))) throw new Error("Unknown client filter " + part);
const names = inventory.filter(name => !parts.length || parts.some(part => name.includes(part)));
const driver = process.env.TSONIC_DRIVER;
if (Boolean(driver) !== Boolean(process.env.TSONIC_PROVIDER)) throw new Error("Specify TSONIC_DRIVER and TSONIC_PROVIDER together");
const clients = !parts.length && !platform ? [] : null;
const runClient = driver ? (await import(pathToFileURL(resolve(driver)))).runClient : runJavaScript;

// Every provider builds and runs every client. SslStream does not expose
// the OpenSSL callbacks, ticket keys or configuration queries below.
const csharp = JSON.parse(readFileSync(join(provider, "package.json"), "utf8")).name === "@tsonic/node-csharp";
const unsupported = new Map([
    ["tls/callback.ts", "alpnCallback"], ["tls/selector.ts", "alpnCallback"],
    ["tls/release.ts", "alpnCallback"], ["https/handshake.ts", "alpnCallback"],
    ["tls/tickets.ts", "getTicketKeys"], ["https/tickets.ts", "getTicketKeys"],
    ["tls/signatures.ts", "sigalgs"], ["tls/ciphers.ts", "getCiphers"]
]);

function run([program, ...inputs], cwd) {
    return new Promise(done => execFile(program, inputs, { cwd, timeout: 60000 }, (error, output, errors) => {
        done({ ok: error === null, output, code: error === null ? 0 : error.code, signal: error?.signal, errors });
    }).stdin.end());
}

async function runJavaScript(folder) {
    mkdirSync(join(folder, "node_modules/@tsonic"), { recursive: true });
    symlinkSync(root, join(folder, "node_modules", library), "dir");
    writeFileSync(join(folder, "package.json"), JSON.stringify({ private: true, type: "module", dependencies: { [library]: "*" } }));
    writeFileSync(join(folder, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["js"] }));
    const built = await run(compiler, folder);
    if (!built.ok) return { ...built, code: "build" };
    const command = [process.execPath, "out/js/start.mjs"];
    const result = await run(command, folder);
    return { ...result, ok: typeof result.code === "number", command };
}

async function repeat(name, folder, command, wanted) {
    if (process.platform !== "linux") return null;
    const program = command.map(word => "'" + word.replaceAll("'", "'\\''") + "'").join(" ");
    if (name === "worker_threads/final.ts" && JSON.parse(readFileSync(join(provider, "package.json"), "utf8")).name === "@tsonic/node-mojo") {
        for (let attempt = 2; attempt <= 200; attempt++) {
            const again = await run(command, folder);
            if (!again.ok || again.errors) return `run ${attempt} exit ${again.signal ?? again.code} ${again.errors}`;
            if (again.output !== wanted) return `run ${attempt} ${difference(wanted, again.output)}`;
        }
    }
    if (name === "process/status-exit.ts") {
        const child = await run(["sh", "-c", 'ulimit -c 0 && exec "$@"', "abort", ...command, "abort"], folder);
        if (child.signal !== "SIGABRT") return "expected SIGABRT, received " + child.signal + child.errors;
        for (const mode of ["raw", "nested"]) {
            const inspect = `saved=$(stty -g) && ${program} ${mode} && test "$saved" = "$(stty -g)"`;
            const terminal = await run(["script", "-qefc", inspect, "/dev/null"], folder);
            if (!terminal.ok) return mode + " terminal not restored " + terminal.output + terminal.errors;
        }
    }
    if (name === "tty/standard.ts") {
        const tty = await run(["script", "-qefc", "stty cols 80 rows 24 -onlcr && exec " + program, "/dev/null"], folder);
        const cursor = "\x1b[1G\x1b[1;1H\x1b[1C\x1b[2K\x1b[0J";
        if (!tty.ok || tty.output !== cursor.repeat(2) + "\x1b[1;1H\x1b[0Jterminal checks passed\n") {
            return "terminal output " + JSON.stringify(tty.output) + tty.errors;
        }
    }
    return null;
}

// The first line that is different.
function difference(wanted, given) {
    const a = wanted.split("\n"), b = given.split("\n"), at = a.findIndex((line, index) => line !== b[index]);
    return at < 0 ? `more output: ${JSON.stringify(b[a.length])}` : `line ${at + 1}: wanted ${JSON.stringify(a[at])}, is ${JSON.stringify(b[at])}`;
}

async function check(name, folder, endpoint) {
    if (name === "dns/records.ts" && endpoint === undefined) {
        return withDns(address => check(name, folder, address));
    }
    mkdirSync(join(folder, "src"), { recursive: true });
    const generated = units.includes(name) ? suffixCase(name === units[1], Boolean(driver)) :
        name === os ? osCase() : generatedPaths.includes(name) ? pathCase(name === generatedPaths[1], folder) : processCases.get(name);
    if (generated) writeFileSync(join(folder, "src/main.ts"), generated.source);
    else if (endpoint) {
        const program = readFileSync(join(cases, name), "utf8").replace("127.0.0.1:0", endpoint);
        writeFileSync(join(folder, "src/main.ts"), program);
    } else copyFileSync(join(cases, name), join(folder, "src/main.ts"));
    if (name.startsWith("child_process/")) copyFileSync(join(root, "test/platform/echo.mjs"), join(folder, "echo.mjs"));
    if (name.startsWith("tls/") || name.startsWith("https/") || name.startsWith("http2/secure")) {
        // Ephemeral identity confined to this case's temporary directory.
        const extra = name === "tls/tail.ts" ? [] : ["-addext", "subjectAltName=DNS:localhost"];
        const identity = await run(["openssl", "req", "-x509", "-newkey", "ec",
            "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-days", "1",
            "-subj", "/CN=localhost", ...extra,
            "-keyout", "loopback.key", "-out", "loopback.crt"], folder);
        if (!identity.ok) return "Cannot create local TLS test identity. " + identity.errors;
    }
    const { ok, code, output, errors, command } = await runClient(folder, provider);
    if (!ok) return output + errors + "exit " + code;
    const macTls13 = process.platform === "darwin" && name === "tls/negotiation.ts";
    if (csharp && (unsupported.has(name) || name === "tls/lists.ts" || macTls13)) {
        const expected = macTls13 ? "ERR_TLS_INVALID_PROTOCOL_VERSION: TLS 1.3 is unavailable with this macOS TLS provider" :
            name === "tls/lists.ts" ? "ERR_SSL_NO_CIPHER_MATCH:" :
            "ERR_TLS_UNSUPPORTED_OPTION: " + unsupported.get(name) + " is unavailable with SslStream";
        return code === 1 && errors.includes(expected) ? null :
            "Expected exit 1 with " + expected + ", received " + code + "\n" + errors;
    }
    const wanted = generated?.expected ?? readFileSync(join(cases, name.replace(/ts$/, "out")), "utf8");
    if (code !== (generated?.code ?? 0)) return output + errors + "exit " + code;
    const extra = await repeat(name, folder, command, wanted);
    if (extra !== null) return extra;
    if (generated?.error && !errors.includes(generated.error)) return "expected " + generated.error + ", received " + errors;
    if (name === "dns/missing.ts" && errors) process.stderr.write(errors);
    if (name === "process/handles.ts" && errors !== "independent diagnostic\n") {
        return "Expected diagnostic after ending a stderr wrapper, received " + JSON.stringify(errors);
    }
    if (generated?.compare) return generated.compare(output);
    if (name === "console/default.ts") {
        const diagnostic = "Assertion failed: free a\nwarn w\nerror e\nTrace: trace t\n";
        if (errors !== diagnostic) return "stderr " + difference(diagnostic, errors);
        const timed = /^running: (\d+\.\d{3})ms part one\nrunning: (\d+\.\d{3})ms\n/.exec(output);
        if (!timed || Number(timed[2]) < Number(timed[1])) return "invalid timer output " + output;
        const fixed = output.slice(timed[0].length);
        return fixed === wanted ? null : difference(wanted, fixed);
    }
    const warning = join(cases, name.replace(/ts$/, "warnings"));
    if (existsSync(warning)) {
        const actual = [...errors.matchAll(/\b(\w+Warning):/g)].map(match => match[1]).join("\n") + "\n";
        const expected = readFileSync(warning, "utf8");
        if (expected !== actual) return "warnings " + difference(expected, actual);
    }
    return output === wanted ? null : difference(wanted, output);
}

mkdirSync(join(provider, ".temp"), { recursive: true });
const work = mkdtempSync(join(provider, ".temp/run-")), failed = [];
let next = 0;
async function worker() {
    while (next < names.length) {
        const name = names[next++];
        try {
            const folder = join(work, name.replace(/[/.]/g, "-"));
            const reason = await check(name, folder);
            if (reason !== null) failed.push(`FAIL ${name}\n${reason}`);
            else clients?.push(readFileSync(join(folder, "src/main.ts"), "utf8"));
        } catch (error) {
            failed.push(`FAIL ${name}\n${error.message}`);
        }
    }
}
try {
    await Promise.all(Array.from({ length: 4 }, worker));
} finally {
    rmSync(work, { recursive: true });
}
for (const text of failed.sort()) console.log(text);
console.log(`${names.length - failed.length} of ${names.length} cases passed`);
process.exitCode = failed.length === 0 && names.length > 0 ? 0 : 1;

if (clients && process.exitCode === 0) {
    const reader = resolve(process.env.TSONIC_USES ?? join(root, "../tsonic-js/test/support/uses.mjs"));
    const { collectUses } = await import(pathToFileURL(reader));
    const { checkUses } = await import("../architecture/api/scope.mjs");
    checkUses(collectUses(root, clients));
}
