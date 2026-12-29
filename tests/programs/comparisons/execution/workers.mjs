import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const worker = fileURLToPath(new URL("worker.mjs", import.meta.url));
const patience = 600_000;

// Only LF terminates a result. U+2028 and U+2029 can occur in a JSON string.
// If the process exits mid-record, results() reports the missing project.
export function records(receive) {
    let pending = "";
    return chunk => {
        const lines = (pending + chunk).split("\n");
        pending = lines.pop();
        for (const line of lines) {
            receive(JSON.parse(line));
        }
    };
}

// One process for these names. It ends early if a project takes too long or ends the process.
async function start(request, path, found) {
    await writeFile(path, JSON.stringify(request));
    const child = spawn(process.execPath, ["--max-old-space-size=3000", worker, path], {
        stdio: ["ignore", "pipe", "pipe"],
    });
    let said = "",
        timer;
    const wait = () => {
        clearTimeout(timer);
        timer = setTimeout(() => child.kill("SIGKILL"), patience);
    };
    wait();
    child.stderr.setEncoding("utf8").on("data", text => {
        said = (said + text).slice(-4000);
    });
    child.stdout.setEncoding("utf8").on(
        "data",
        records(row => {
            wait();
            found.set(row.name, row);
        }),
    );
    const status = await new Promise((resolve, reject) =>
        child.once("error", reject).once("close", (code, signal) => resolve(code ?? signal)),
    );
    clearTimeout(timer);
    return { status, said };
}

// The result of every project by its name. After a process that ended early the next one goes on behind the project it had.
export async function results(request, names) {
    const found = new Map();
    await mkdir(request.work, { recursive: true });
    for (let left = names, round = 0; left.length > 0; round += 1) {
        const { status, said } = await start(
            { ...request, names: left },
            join(request.work, "request" + round + ".json"),
            found,
        );
        left = left.filter(name => !found.has(name));
        if (left.length === 0) {
            break;
        }
        found.set(left[0], {
            name: left[0],
            times: {},
            failed: "The process ended with " + status + ". " + (said.match(/^.*(?:Error|FATAL).*$/m)?.[0] ?? ""),
        });
        left = left.slice(1);
    }
    return found;
}
