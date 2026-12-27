import {tmpdir} from "node:os";
import {mkdtempSync, rmSync, readFileSync, realpathSync, readdirSync, statSync, existsSync} from "node:fs";
import {resolve, join, dirname, relative, isAbsolute} from "node:path";
import {execFileSync} from "node:child_process";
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

export function evaluated(project, framework) {
    const text = execFileSync("dotnet", ["msbuild", resolve(project), "-nologo", "-m:1",
        "-getProperty:TargetFramework,NETCoreSdkVersion,NetCoreTargetingPackRoot,MSBuildToolsPath,AllowUnsafeBlocks,Features,DefineConstants,LangVersion,DisableTransitiveProjectReferences,TargetPath,MSBuildProjectFullPath,MSBuildAllProjects",
        "-getItem:KnownFrameworkReference,Compile,Using,_MSBuildProjectReferenceExistent,PackageReference,PackageVersion",
        "-p:Configuration=Release", "-p:SkipResolvePackageAssets=true", "-target:PrepareProjectReferences,AddImplicitDefineConstants",
        ...(framework ? ["-p:TargetFramework=" + framework] : [])], {
        cwd:dirname(project), timeout:30000, encoding:"utf8", maxBuffer:67108864,
        stdio:["ignore","pipe","pipe"], env:{...process.env, DOTNET_NOLOGO:"1"}
    });
    const {Properties:p, Items} = JSON.parse(text);
    const item = Items.KnownFrameworkReference.find(row => row.Identity === "Microsoft.NETCore.App"
        && row.TargetFramework === p.TargetFramework && row.TargetingPackName === "Microsoft.NETCore.App.Ref");
    const version = item?.TargetingPackVersion ?? "";
    return [p.TargetFramework, p.NETCoreSdkVersion, version, p.NetCoreTargetingPackRoot, p.MSBuildToolsPath,
        p.AllowUnsafeBlocks, p.Features, join(dirname(resolve(project)), "node_modules"), text, ...Items.Compile.map(row => row.FullPath), "",
        ...Items._MSBuildProjectReferenceExistent.filter(row => row.ReferenceOutputAssembly?.toLowerCase() !== "false")
            .flatMap(row => [row.FullPath, row.NearestTargetFramework ?? ""])];
}

export function projectImage(evaluation) {
    const {Properties:p, Items} = JSON.parse(evaluation);
    const project = p.MSBuildProjectFullPath;
    const image = statSync(p.TargetPath,{throwIfNoEntry:false});
    const inputs = [project,...p.MSBuildAllProjects.split(";").filter(Boolean),
        ...Items.Compile.map(row=>row.FullPath)];
    if (!image?.isFile() || inputs.some(path => {
        const source = statSync(resolve(dirname(project),path),{throwIfNoEntry:false});
        return !source || source.mtimeMs > image.mtimeMs;
    })) throw Error("Missing or stale " + p.TargetPath + ". Run dotnet build '" + project.replaceAll("'", "'\\''") + "' -c Release");
    return p.TargetPath;
}

export function pack(root, version, target) {
    const ref = join(root, "Microsoft.NETCore.App.Ref", version, "ref", target);
    if (!existsSync(ref)) throw Error("Expected SDK reference pack at " + ref);
    return readdirSync(ref).filter(name => name.endsWith(".dll")).sort().map(name => join(ref,name));
}

function inside(root, path) {
    const file = realpathSync(resolve(root, path));
    const tail = relative(realpathSync(root), file);
    if (isAbsolute(tail) || tail === ".." || tail.startsWith("../")) throw Error("Asset outside package: " + path);
    return file;
}

// Keep project, runtime and compile rows separate. No assembly is imported.
export function assets(project, target, evaluation) {
    const file = join(dirname(project), "obj/project.assets.json");
    const restore = file + ": Run dotnet restore '" + project.replaceAll("'", "'\\''") + "'";
    if (!existsSync(file)) throw Error(restore);
    const data = JSON.parse(readFileSync(file,"utf8"));
    if (realpathSync(data.project.restore.projectPath) !== realpathSync(project)) throw Error(restore);
    const graph = data.targets[target];
    if (!graph) throw Error("No restored " + target + ". " + restore);
    const result = [file];
    const {Items} = JSON.parse(evaluation);
    for (const row of Items.PackageVersion) result.push("central",row.Identity,row.Version ?? "");
    for (const row of Items.PackageReference) result.push("required",row.Identity,row.VersionOverride || row.Version || "");
    for (const [name,row] of Object.entries(data.project.frameworks?.[target]?.dependencies ?? {}))
        if (row.target === "Package") result.push("restored",name,row.version ?? "");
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

export function inspectFields(tools, reference, source, paths, rows) {
    const cwd = mkdtempSync(join(tmpdir(), "tsonic-fields-"));
    const roslyn = join(tools, "Roslyn", "bincore");
    const assembly = join(cwd, "Reader.dll");
    const options = {cwd, timeout:30000, encoding:"utf8", maxBuffer:4194304};
    try {
        execFileSync("dotnet", [join(roslyn,"csc.dll"), "-nologo", "-noconfig", "-out:" + assembly,
            ...["Microsoft.CodeAnalysis","Microsoft.CodeAnalysis.CSharp"].map(n => "-r:" + join(roslyn,n+".dll")),
            ...readdirSync(reference).filter(n => n.endsWith(".dll")).map(n => "-r:" + join(reference,n)), source], options);
        const result = execFileSync("dotnet", ["exec","--runtimeconfig",join(roslyn,"csc.runtimeconfig.json"),
            "--depsfile",join(roslyn,"csc.deps.json"),assembly,reference,...paths], {...options,input:rows.join("\n")});
        return result.split(/\r?\n/).slice(0,-1);
    } finally {
        rmSync(cwd,{recursive:true,force:true});
    }
}
