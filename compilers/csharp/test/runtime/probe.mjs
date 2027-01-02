import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { temporaryDirectory } from "../support/temporary.mjs";
import { basename, isAbsolute, join } from "node:path";

// What a runtime file names in another one.
const needs = {
    "Fault.cs": ["text/Scalars.cs", "text/Boundary.cs"],
    "storage/Loan.cs": ["collections/Maybe.cs"],
    "collections/Fixed.cs": ["collections/Maybe.cs"],
    "collections/Maybe.cs": ["collections/Items.cs", "storage/Loan.cs"],
};

// The values that end and copy themselves.
export const values = ["collections/Items.cs", "storage/Loan.cs", "collections/Maybe.cs"];

export function run(files, source, replacements = {}) {
    const cwd = temporaryDirectory("csharp runtime ");
    const all = new Set(files);
    for (const name of all) {
        for (const path of needs[name] ?? []) {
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
    if (all.has("storage/Callable.cs")) {
        writeFileSync(join(cwd, "Right.cs"), right);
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

// A function of the program that calls a delegate and disposes its target at the end.
const right = `
using System;
namespace Tsonic.Runtime;
sealed class Right(Action action) : Callable
{
    internal override bool Releases => true;
    internal static void Call(Callable right) => ((Right)right).Invoke();
    private void Invoke() => action();
    public override void Step(ref Pending pending) => ImportedEnd.Step(action, ref pending);
}
`;

export const tasks = [
    "Fault.cs",
    "collections/Items.cs",
    "text/Message.cs",
    "storage/Loan.cs",
    "storage/Binding.cs",
    "storage/Callable.cs",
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

    public void Admit(Root root, bool independent)
    {
        Admissions++;
        Independent = independent;
        Active = root;
        Action stop = () => { Stops++; root.End(); };
        Action wake = () => { System.Threading.Interlocked.Increment(ref Wakes); Signal.Set(); };
        root.Install(new Right(stop), Right.Call, new Right(wake), Right.Call);
    }
}
`;
