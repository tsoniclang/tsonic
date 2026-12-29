// Check the Node interface and status through an installed client.
const imports = 'import { exitCode, setExitCode, stdout } from "node:process";';
const line = "0123456789abcdef".repeat(32) + "\n";
const count = 512;

function status(body, options = {}) {
    const extra = options.wait ? 'import { readFile } from "node:fs/promises";' : "";
    const main = options.wait ? "async function main(): Task<void>" : "function main(): void";
    return {
        code: 3,
        expected: "",
        ...options,
        source: `${imports}
${extra}
export ${main} {
    if (exitCode() !== null) throw new Error("initial status");
    setExitCode(3);
    if ((exitCode() ?? 0) !== 3) throw new Error("read status");
    ${body}
}
`,
    };
}

export const processCases = new Map([
    ["process/status-end.ts", status("")],
    [
        "process/status-exit.ts",
        {
            source: `import { abort, argv, exit, onExit, stdin } from "node:process";
export function main(): void {
    const args = argv();
    if (args.len() === 3 && args[2] === "abort") abort();
    if (args.len() === 3 && args[2] === "raw") {
        const input = stdin();
        input.setRawMode(true);
        if (!input.isRaw()) throw new Error("stdin mode");
        exit(0);
    }
    if (args.len() === 3 && args[2] === "nested") {
        onExit((code: int32): void => {
            const input = stdin();
            input.setRawMode(true);
            if (!input.isRaw()) throw new Error("nested stdin mode");
            exit(0);
        });
    }
    exit(4);
}
`,
            expected: "",
            code: 4,
        },
    ],
    [
        "process/status-wait.ts",
        status(
            `const data = await readFile("src/main.ts");
    if (data.len() === 0 || (exitCode() ?? 0) !== 3) throw new Error("after wait");`,
            { wait: true },
        ),
    ],
    ["process/status-throw.ts", status('throw new Error("uncaught after 3");', { code: 1, error: "uncaught after 3" })],
    [
        "process/status-clear.ts",
        status(
            `setExitCode(null);
    if (exitCode() !== null) throw new Error("clear status");`,
            { code: 0 },
        ),
    ],
    [
        "process/status-pipe.ts",
        status(
            `const out = stdout();
    for (let n: int32 = 0; n < ${count}; n++) out.write(${JSON.stringify(line)});`,
            { expected: line.repeat(count) },
        ),
    ],
    [
        "process/host.ts",
        {
            source: `import { isEmpty, startsWith } from "common:text";
import { argv, execArgv, execPath, cwd, chdir, environment, pid, ppid, platform, arch,
    title, setTitle, uptime, hrtime, cpuUsage, threadCpuUsage, memoryUsage, resourceUsage,
    constrainedMemory, availableMemory, getuid, geteuid, getgid, getegid, getgroups, umask,
    kill, setuid, setgid } from "node:process";
export function main(): void {
    if (argv().len() < 2 || execArgv().len() !== 0 || execPath().isEmpty()) throw new Error("arguments");
    if (pid() <= 0 || ppid() <= 0 || platform() !== "${process.platform}" || arch() !== "${process.arch}") throw new Error("system");
    if (getuid() !== ${process.getuid()} || geteuid() !== ${process.geteuid()} ||
        getgid() !== ${process.getgid()} || getegid() !== ${process.getegid()}) throw new Error("account");
    const groups = getgroups();
    if (groups.len() !== ${process.getgroups().length}) throw new Error("groups");
    ${process
        .getgroups()
        .map((id, i) => `if (groups[${i}] !== ${id}) throw new Error("group ${i}");`)
        .join("\n    ")}
    const mask = umask();
    if (umask(63) !== mask || umask() !== 63 || umask(mask) !== 63) throw new Error("mask");
    const vars = environment();
    vars.set("TSONIC_LOCAL_TEST", "x=y é");
    let found = false;
    for (const name of vars.names()) if (name === "TSONIC_LOCAL_TEST") found = true;
    if (!found || (vars.get("TSONIC_LOCAL_TEST") ?? "") !== "x=y é") throw new Error("setting");
    vars.unset("TSONIC_LOCAL_TEST");
    if (vars.has("TSONIC_LOCAL_TEST")) throw new Error("unset");
    setTitle("run");
    if (title() !== "run") throw new Error("title");
    const folder = cwd();
    chdir("src");
    if (cwd() !== folder + "/src") throw new Error("chdir");
    chdir(folder);
    try { chdir("missing-directory"); throw new Error("missing"); }
    catch (error) { if (!error.message.startsWith("ENOENT:")) throw move(error); }
    const start = hrtime();
    const cpu = cpuUsage(cpuUsage());
    const thread = threadCpuUsage(threadCpuUsage());
    if (cpu.user < 0 || cpu.system < 0 || thread.user < 0 || thread.system < 0) throw new Error("CPU");
    if (resourceUsage().maxRSS <= 0 || memoryUsage().rss <= 0 || availableMemory() <= 0 || constrainedMemory() < 0) throw new Error("memory");
    if (uptime() < 0 || hrtime() < start) throw new Error("time");
    try { kill(pid(), "fake"); throw new Error("signal"); }
    catch (error) { if (!error.message.startsWith("ERR_UNKNOWN_SIGNAL:")) throw move(error); }
    try { setuid("tsonic-absent-account-name-for-process-test"); throw new Error("user"); }
    catch (error) { if (!error.message.startsWith("ERR_UNKNOWN_CREDENTIAL:")) throw move(error); }
    try { setgid("tsonic-absent-account-name-for-process-test"); throw new Error("group"); }
    catch (error) { if (!error.message.startsWith("ERR_UNKNOWN_CREDENTIAL:")) throw move(error); }
}
`,
            expected: "",
        },
    ],
    [
        "process/interface.ts",
        {
            source: `import { version, versions, release, stdout } from "node:process";
export function main(): void {
    stdout().write(version() + "\\n" + (versions().get("node") ?? "") + "\\n" + release() + "\\n");
}
`,
            expected: [process.version, process.versions.node, process.release.name, ""].join("\n"),
        },
    ],
]);
