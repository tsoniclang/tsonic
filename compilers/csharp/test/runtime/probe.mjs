import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { temporaryDirectory } from "../support/temporary.mjs";
import { basename, isAbsolute, join } from "node:path";

export function run(files, source, replacements = {}) {
    const cwd = temporaryDirectory("csharp runtime ");
    const all = new Set(files);
    if (all.has("Fault.cs")) {
        writeFileSync(
            join(cwd, "FaultSites.cs"),
            `namespace Tsonic.Runtime;
internal static class FaultSites {
    internal static Fault.Site CheckSite(uint id) => id == 7 ? new(1, id, "source.ts", 11, 14)
        : throw new global::System.InvalidOperationException();
}`,
        );
        for (const path of ["text/Text.cs", "text/Boundary.cs"]) {
            all.add(path);
        }
    }
    for (const name of all) {
        let text = readFileSync(isAbsolute(name) ? name : "runtime/" + name, "utf8");
        if (Object.hasOwn(replacements, name)) {
            const [from, to] = replacements[name];
            if (text.split(from).length !== 2) {
                throw new Error("Expected one probe replacement in " + name);
            }
            text = text.replace(from, to);
        }
        writeFileSync(join(cwd, basename(name)), text);
    }
    writeFileSync(join(cwd, "Probe.cs"), source);
    writeFileSync(
        join(cwd, "Probe.csproj"),
        `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net11.0</TargetFramework>
    <AllowUnsafeBlocks>true</AllowUnsafeBlocks>
    <OutputType>Exe</OutputType>
  </PropertyGroup>
</Project>
`,
    );
    try {
        execFileSync("dotnet", ["run", "--disable-build-servers", "--project", "Probe.csproj"], {
            cwd,
            timeout: 60000,
            encoding: "utf8",
        });
    } catch (error) {
        throw new Error(error.stdout + error.message, { cause: error });
    }
}

export const tasks = [
    "Fault.cs",
    "collections/Items.cs",
    "text/Message.cs",
    "storage/Loan.cs",
    "storage/Binding.cs",
    "storage/Pending.cs",
    ...["Background", "Closed", "Native", "Outcome", "Registration", "Task", "Wait"].map(
        name => "async/" + name + ".cs",
    ),
];

// Stand in for the two package rights. Tests explicitly choose every
// poll and retirement and can check that notification did no other work.
export const frame = `
sealed class FrameProbe
{
    public Root Active { get; private set; } = null!;
    public int Admissions;
    public int Wakes;
    public int Stops;
    public bool Independent;
    public readonly System.Threading.AutoResetEvent Signal = new(false);

    private static void Call(Binding action) => action.Function<Action>()();
    public void Admit(Root root, bool independent)
    {
        Admissions++;
        Independent = independent;
        Active = root;
        Action stop = () => { Stops++; root.End(); };
        Action wake = () => { System.Threading.Interlocked.Increment(ref Wakes); Signal.Set(); };
        root.Install(Binding.Import(stop), Call, Binding.Import(wake), Call);
    }
}
`;
