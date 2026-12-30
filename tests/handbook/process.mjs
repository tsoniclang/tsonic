// Child processes with a limit of time and output.
import { execFile } from "node:child_process";
import { availableParallelism } from "node:os";

const environment = { ...process.env, CARGO_NET_OFFLINE: "true", DOTNET_CLI_TELEMETRY_OPTOUT: "1" };

// Never fails: `status` is 0, the exit code, or the signal or reason that ended the process.
export function run(folder, [file, ...words], { minutes = 1, env = {} } = {}) {
    return new Promise(done => {
        const options = {
            cwd: folder,
            env: { ...environment, ...env },
            timeout: minutes * 60000,
            maxBuffer: 64 << 20,
        };
        const child = execFile(file, words, options, (error, output, errors) => {
            const status = error === null ? 0 : (error.signal ?? error.code);
            done({
                status,
                output,
                text: output + errors + (typeof status === "string" ? `Ended by ${status}\n` : ""),
            });
        });
        child.stdin.end();
    });
}

export async function checked(folder, command, options) {
    const result = await run(folder, command, options);
    if (result.status !== 0) {
        throw new Error(command.join(" ") + "\n" + result.text);
    }
    return result.output;
}

// Runs one job after another in each of `most` lanes.
export async function inLanes(most, rows, job) {
    let next = 0;
    const lane = async () => {
        while (next < rows.length) {
            await job(rows[next++]);
        }
    };
    await Promise.all(Array.from({ length: Math.min(most, availableParallelism(), rows.length) }, lane));
}
