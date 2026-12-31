// Builds each case of ../test/cases/ as a package that has this library installed, runs it, and compares the output.
//   node test/support/run.mjs [PART…]
// TSONIC_JS is the start file of another tsonic-js. Without it the installed command is used.
import { withFetch } from "../network/fetch.mjs";
import { withFrames } from "../network/websocket.mjs";
import { dateCase } from "../platform/date.mjs";
import { urlCases } from "../platform/url-cases.mjs";
import { execFile } from "node:child_process";
import {
    mkdirSync,
    mkdtempSync,
    readFileSync,
    readdirSync,
    rmSync,
    symlinkSync,
    copyFileSync,
    writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../.."),
    cases = join(root, "../test/cases"),
    parts = process.argv.slice(2);
const { name: library } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const command =
    process.env.TSONIC_JS === undefined
        ? ["tsonic", "build", "js"]
        : [process.execPath, resolve(process.env.TSONIC_JS), "build"];
const inventory = readdirSync(cases, { recursive: true })
    .filter(name => name.endsWith(".ts"))
    .sort();
const urls = "url/platform.ts";
const dates = "date/zone.ts";
inventory.push(urls, dates);
const local = join(root, "test/platform/javascript");
const boundaries = "javascript/date-zone.ts";
const host = driver =>
    driver
        ? []
        : [
              boundaries,
              ...readdirSync(local)
                  .filter(file => file.endsWith(".ts"))
                  .map(file => "javascript/" + file),
          ];
const names = [...inventory, ...host(process.env.TSONIC_DRIVER)].filter(
    name => !parts.length || parts.some(part => name.includes(part)),
);
const driver = process.env.TSONIC_DRIVER;
if (Boolean(driver) !== Boolean(process.env.TSONIC_PROVIDER)) {
    throw new Error("Specify TSONIC_DRIVER and TSONIC_PROVIDER together");
}
const provider = resolve(process.env.TSONIC_PROVIDER ?? root);
const clients = parts.length ? null : [];
const runClient = driver ? (await import(pathToFileURL(resolve(driver)))).runClient : runJavaScript;

function run([program, ...inputs], cwd) {
    return new Promise(done =>
        execFile(program, inputs, { cwd, timeout: 60000 }, (error, output, errors) => {
            done({ ok: error === null, output, code: error === null ? 0 : error.code, errors });
        }),
    );
}

async function runJavaScript(folder) {
    mkdirSync(join(folder, "node_modules/@tsonic"), { recursive: true });
    symlinkSync(root, join(folder, "node_modules", library), "dir");
    const common = "@tsonic/common";
    symlinkSync(resolve(root, "../../../common"), join(folder, "node_modules", common), "dir");
    writeFileSync(
        join(folder, "package.json"),
        JSON.stringify({ private: true, type: "module", dependencies: { [common]: "*", [library]: "*" } }),
    );
    writeFileSync(join(folder, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["js"] }));
    const built = await run(command, folder);
    if (!built.ok) {
        return { ...built, code: "build" };
    }
    const result = await run([process.execPath, "out/js/start.mjs"], folder);
    return { ...result, ok: typeof result.code === "number" };
}

// The first line that is different.
function difference(wanted, given) {
    const a = wanted.split("\n"),
        b = given.split("\n"),
        at = a.findIndex((line, index) => line !== b[index]);
    return at < 0
        ? `more output: ${JSON.stringify(b[a.length])}`
        : `line ${at + 1}: wanted ${JSON.stringify(a[at])}, is ${JSON.stringify(b[at])}`;
}

async function check(name, folder, endpoint) {
    if (name === "fetch/live.ts" && endpoint === undefined) {
        return withFetch(url => check(name, folder, url));
    }
    if (name.startsWith("websocket/") && name !== "websocket/invalid.ts" && endpoint === undefined) {
        return withFrames(url => check(name, folder, url));
    }
    mkdirSync(join(folder, "src"), { recursive: true });
    const origin = name.startsWith("javascript/") ? join(root, "test/platform") : cases;
    const generated =
        name === urls ? urlCases() : name === dates || name === boundaries ? dateCase(name === boundaries) : null;
    if (generated) {
        writeFileSync(join(folder, "src/main.ts"), generated.source);
    } else if (endpoint) {
        const program = readFileSync(join(origin, name), "utf8").replace(/(?:ws|http):\/\/127\.0\.0\.1:0/, endpoint);
        writeFileSync(join(folder, "src/main.ts"), program);
    } else {
        copyFileSync(join(origin, name), join(folder, "src/main.ts"));
    }
    const { ok, code, output, errors } = await runClient(folder, provider);
    if (!ok) {
        return output + errors + "exit " + code;
    }
    const wanted = generated?.expected ?? readFileSync(join(origin, name.replace(/ts$/, "out")), "utf8");
    if (name === "websocket/invalid.ts" && !driver) {
        const disabled = await run([process.execPath, "--no-experimental-websocket", "out/js/start.mjs"], folder);
        if (disabled.code !== 0 || disabled.output !== "unsupported\n") {
            return "Missing WebSocket check failed " + disabled.errors;
        }
    }
    if (name.endsWith("-error.ts")) {
        if (code !== 1 || !errors.includes("Error: listener failure")) {
            return "Expected uncaught listener failure, exit 1. Received " + code + "\n" + errors;
        }
    } else if (code !== 0) {
        return output + errors + "exit " + code;
    }
    if (!driver && ["timers/lifetime.ts", "abort/reason.ts", "javascript/after-main.ts"].includes(name)) {
        const message =
            "TimeoutOverflowWarning: 2147483648 does not fit into a 32-bit signed integer.\nTimeout duration was set to 1.";
        const warning = errors
            .replace(/^\(node:\d+\) /, "")
            .split("\n", 2)
            .join("\n");
        if (warning !== message) {
            return "unexpected timer warning " + errors;
        }
    }
    if (name === "console/operations.ts") {
        const stderr = readFileSync(join(cases, "console/operations.err"), "utf8");
        if (errors !== stderr) {
            return "stderr " + difference(stderr, errors);
        }
    }
    if (name === "console/timing.ts") {
        if (!errors.startsWith("Trace: end here\n    at ") || !errors.includes("\nTrace\n    at ")) {
            return "missing trace " + errors;
        }
        const labels = output.replace(/^(default|watch): [0-9.]+(?:ms|s)$/gm, "$1");
        return labels === wanted ? null : difference(wanted, labels);
    }
    return output === wanted ? null : difference(wanted, output);
}

mkdirSync(join(provider, ".temp"), { recursive: true });
const work = mkdtempSync(join(provider, ".temp/run-")),
    failed = [];
let next = 0;
async function worker() {
    while (next < names.length) {
        const name = names[next++];
        try {
            const folder = join(work, name.replace(/[/.]/g, "-"));
            const reason = await check(name, folder);
            if (reason !== null) {
                failed.push(`FAIL ${name}\n${reason}`);
            } else if (!name.startsWith("javascript/")) {
                clients?.push(readFileSync(join(folder, "src/main.ts"), "utf8"));
            }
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
for (const text of failed.sort()) {
    console.log(text);
}
console.log(`${names.length - failed.length} of ${names.length} cases passed`);
process.exitCode = failed.length === 0 && names.length > 0 ? 0 : 1;

if (clients && process.exitCode === 0) {
    const reader = resolve(process.env.TSONIC_USES ?? join(root, "../../../../compilers/js/test/support/uses.mjs"));
    const { collectUses } = await import(pathToFileURL(reader));
    const { checkUses } = await import("../architecture/api/scope.mjs");
    checkUses(collectUses(root, clients));
}
