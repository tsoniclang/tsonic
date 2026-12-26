// Stage the local installation for the launcher's current host. Never publish.
import { cp, copyFile, mkdir, readFile, realpath } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { dependency, root } from "./command-package.mjs";

const host = process.env.TSONIC_HOST ? resolve(process.env.TSONIC_HOST) : dependency("host","tsonic");
const launcher = join(host,"launcher");
const { machine, suffix } = await import(pathToFileURL(join(launcher,"program.mjs")));
const { stageBackend, stageBinary, pack } = await import(pathToFileURL(join(launcher,"release.mjs")));
const manifest = async folder => JSON.parse(await readFile(join(folder,"package.json"),"utf8"));

async function archives(install, notices, destination) {
    const platform = machine();
    const { version } = await manifest(root);
    const data = "share/tsonic-csharp";
    const built = (await readFile(join(install,data,"version"),"utf8")).trim();
    if (version !== built || version !== (await manifest(launcher)).version)
        throw new Error("Launcher, compiler and package versions must match");
    await mkdir(destination);
    const backend = join(destination,"csharp");
    const binary = join(destination,"csharp-" + suffix(platform));
    stageBackend(backend,"csharp",version);
    await mkdir(join(binary,"bin"),{recursive:true});
    await copyFile(join(install,"bin/tsonic-csharp"),join(binary,"bin/tsonic-csharp"));
    await cp(join(install,data),join(binary,data),{recursive:true});
    // The release owner supplies the combined licence and notices for the actual linked SDK.
    for (const name of ["LICENSE","NOTICE-dotnet.txt"]) {
        if (!(await readFile(join(notices,name),"utf8")).trim()) throw new Error("Empty " + name);
        await copyFile(join(notices,name),join(binary,name));
    }
    await copyFile(join(host,"spec/LICENSE.md"),join(binary,"NOTICE-frontend.md"));
    stageBinary(binary,"csharp",version,platform);
    console.log(pack(backend,destination));
    console.log(pack(binary,destination));
}

const [install,notices,out] = process.argv.slice(2);
if (!out) throw new Error("Expected native installation, notices and a fresh destination");
await archives(await realpath(install),await realpath(notices),resolve(out));
