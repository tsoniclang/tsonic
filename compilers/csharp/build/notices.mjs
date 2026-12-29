// Read the restore record for this NativeAOT generation. No SDK invocation or download.
import { readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";

const [generation, install] = process.argv.slice(2);
if (!install) {
    throw Error("Expected compiler generation and installation directories");
}
const notices = new Map();

async function include(folder, name, owner) {
    const text = await readFile(join(folder, name), "utf8");
    if (!text.trim()) {
        throw Error("Empty " + join(folder, name));
    }
    if (!notices.has(text)) {
        notices.set(text, []);
    }
    notices.get(text).push(owner + "/" + name);
}

async function runtime(assets, framework) {
    const targets = Object.keys(assets.targets).filter(key => key.startsWith("net11.0/"));
    if (targets.length !== 1) {
        throw Error("Expected one .NET 11 runtime identifier");
    }
    const rid = targets[0].split("/")[1];
    const packs = [
        "Microsoft.NETCore.App.Runtime." + rid,
        "Microsoft.NETCore.App.Runtime.NativeAOT." + rid,
        "runtime." + rid + ".Microsoft.DotNet.ILCompiler",
    ];
    for (const name of packs) {
        const asset = framework.downloadDependencies.find(entry => entry.name === name);
        const version = asset?.version.match(/^\[(11\.[\d.]+), \1\]$/)?.[1];
        if (!version) {
            throw Error("Missing exact restore version for " + name);
        }
        const folder = await installed(assets.packageFolders, name.toLowerCase(), version);
        const owner = name + "/" + version;
        if (!name.endsWith(".ILCompiler")) {
            await include(folder, "LICENSE.TXT", owner);
        }
        await include(folder, "THIRD-PARTY-NOTICES.TXT", owner);
    }
}

async function installed(folders, name, version) {
    for (const root of Object.keys(folders)) {
        const path = join(root, name, version);
        try {
            await readFile(join(path, name + ".nuspec"));
            return path;
        } catch (error) {
            if (error.code !== "ENOENT") {
                throw error;
            }
        }
    }
    throw Error("Missing restored package " + name + "/" + version);
}

const assets = JSON.parse(await readFile(join(generation, "obj/project.assets.json"), "utf8"));
const project = assets.project;
const framework = project.frameworks["net11.0"];
if (project.restore.projectName !== "tsonic-csharp" || !framework) {
    throw Error("Expected the C# compiler");
}
const sdk = dirname(framework.runtimeIdentifierGraphPath);
if (!basename(sdk).startsWith("11.")) {
    throw Error("Expected .NET SDK 11");
}
const root = resolve(sdk, "../..");
for (const name of ["LICENSE.txt", "ThirdPartyNotices.txt"]) {
    await include(root, name, ".NET SDK " + basename(sdk));
}
await runtime(assets, framework);

const mit = await readFile(new URL("../LICENSE", import.meta.url), "utf8");
const dependencies = JSON.parse(await readFile(join(generation, "package.json"), "utf8")).dependencies;
const names = Object.keys(dependencies).sort();
for (const name of names) {
    const path = join(generation, "node_modules", name, "package.json");
    const info = JSON.parse(await readFile(path, "utf8"));
    if (info.name !== name || info.version !== dependencies[name] || info.license !== "MIT") {
        throw Error("Review the installed package and license for " + name);
    }
}
const brotli = await readFile(join(generation, "node_modules/@tsonic/common/RFC7932-NOTICE.txt"), "utf8");
if (!brotli.trim()) {
    throw Error("Missing Brotli data notice");
}
const license = [
    "Tsonic C# compiler, runtime and " + names.join(", "),
    mit,
    brotli,
    "The shared compiler has its own MIT license in NOTICE-frontend.md.",
    "The NativeAOT executable includes parts of the .NET runtime and class libraries.",
    "See NOTICE-dotnet.txt for their terms and the third-party notices supplied with .NET.",
].join("\n");
const notice = ["This inventory covers the SDK and restored packs, including components that trimming can remove."];
for (const [text, names] of notices) {
    notice.push(names.join("\n"), text);
}
await writeFile(join(install, "LICENSE"), license + "\n", { flag: "wx" });
await writeFile(join(install, "NOTICE-dotnet.txt"), notice.join("\n\n"), { flag: "wx" });
