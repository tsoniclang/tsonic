import {readFileSync, realpathSync, readdirSync, statSync, existsSync} from "node:fs";
import {resolve, join, dirname, relative, isAbsolute} from "node:path";
import {homedir} from "node:os";
import {createHash} from "node:crypto";

export function image(path, limit) {
    if (statSync(path).size > limit) throw Error("Assembly exceeds byte budget: " + path);
    const data = readFileSync(path);
    if (data.length > limit) throw Error("Assembly changed during read: " + path);
    return new Uint8Array(data);
}

export function digest(bytes) {
    return createHash("sha256").update(Uint8Array.from(bytes)).digest("hex");
}

export function pack(home) {
    const base = home || process.env.DOTNET_ROOT || join(homedir(), ".dotnet");
    const sdk = join(base, "sdk", "11.0.100");
    const ref = join(base, "packs", "Microsoft.NETCore.App.Ref", "11.0.0", "ref", "net11.0");
    if (!existsSync(sdk) || !existsSync(ref)) throw Error("Expected SDK 11.0.100 and reference pack 11.0.0");
    return readdirSync(ref).filter(name => name.endsWith(".dll")).sort().map(name => join(ref,name));
}

function inside(root, path) {
    const file = realpathSync(resolve(root, path));
    const tail = relative(realpathSync(root), file);
    if (isAbsolute(tail) || tail === ".." || tail.startsWith("../")) throw Error("Asset outside package: " + path);
    return file;
}

// Keep project, runtime and compile rows separate. No assembly is imported.
export function assets(project, target) {
    const file = join(dirname(project), "obj/project.assets.json");
    const restore = "Run dotnet restore '" + project.replaceAll("'", "'\\''") + "'";
    if (!existsSync(file)) throw Error(restore);
    const data = JSON.parse(readFileSync(file,"utf8"));
    if (realpathSync(data.project.restore.projectPath) !== realpathSync(project)) throw Error(restore);
    const graph = data.targets[target];
    if (!graph) throw Error("No restored " + target + ". " + restore);
    const result = [file];
    for (const id of Object.keys(graph).sort()) {
        const library = data.libraries[id];
        if (!library) throw Error("Unresolved library " + id);
        if (library.type === "project") {
            result.push("project",id,realpathSync(resolve(dirname(project),library.msbuildProject || library.path)));
            continue;
        }
        const base = Object.keys(data.packageFolders).find(root=>existsSync(join(root,library.path)));
        if (!base) throw Error("Missing " + id + ". " + restore);
        const folder = inside(base,library.path);
        for (const kind of ["compile","runtime"]) {
            for (const path of Object.keys(graph[id][kind] ?? {}).sort()) {
                if (path.endsWith(".dll")) result.push(kind,id,inside(folder,path));
            }
        }
    }
    return result;
}

// ECMA-335 assembly names use the low eight bytes of the public-key hash.
export function publicToken(hex) {
    return createHash("sha1").update(Buffer.from(hex, "hex")).digest().subarray(-8).reverse().toString("hex");
}
