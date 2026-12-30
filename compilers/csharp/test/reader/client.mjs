import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { installProviders, sdkTargets } from "../support/project.mjs";

// The caller may be serving the very request this process is waiting for.
function run(cwd, [executable, ...args]) {
    return new Promise((resolve, reject) => {
        const child = execFile(
            executable,
            args,
            { cwd, timeout: 90000, maxBuffer: 8 << 20 },
            (error, output, errors) => {
                if (error && (error.killed || error.signal || typeof error.code !== "number")) {
                    reject(error);
                    return;
                }
                resolve({ code: error?.code ?? 0, output, errors });
            },
        );
        child.stdin.end();
    });
}

export async function runClient(folder, provider) {
    const { name } = JSON.parse(readFileSync(join(provider, "package.json"), "utf8"));
    const providers = [];
    if (name === "@tsonic/node-native") {
        providers.push(["node-native", provider]);
        providers.push([
            "globals-native",
            process.env.TSONIC_GLOBALS_NATIVE ?? join(dirname(provider), "../js/native"),
        ]);
    } else if (name === "@tsonic/globals-native") {
        providers.push(["globals-native", provider]);
    } else {
        throw new Error("Unknown C# client provider " + name);
    }
    installProviders(folder, providers);
    const options = ["-c", "Release", "--no-restore", "--disable-build-servers", "-m:1"];
    const steps = [
        () => ["dotnet", "restore", "Example.csproj", "--disable-parallel"],
        () => [process.execPath, resolve(process.env.TSONIC_CSHARP_COMMAND), "build"],
        // Only the finished Tsonic build names the native files of the selected packages.
        () => ["dotnet", "build", "Example.csproj", ...options, ...sdkTargets(folder)],
    ];
    for (const step of steps) {
        const result = await run(folder, step());
        if (result.code !== 0) {
            return { ...result, ok: false, buildCode: result.code, code: "build" };
        }
    }
    const command = ["dotnet", "bin/Release/net11.0/Example.dll"];
    return { ...(await run(folder, command)), ok: true, command };
}
