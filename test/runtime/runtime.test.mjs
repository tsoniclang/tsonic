import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import test from "node:test";

function run(files, source) {
    const cwd = mkdtempSync(join(tmpdir(), "csharp runtime "));
    for (const name of files) copyFileSync("src/runtime/" + name, join(cwd, basename(name)));
    writeFileSync(join(cwd, "Probe.cs"), source);
    writeFileSync(join(cwd, "Probe.csproj"), `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net11.0</TargetFramework>
    <AllowUnsafeBlocks>true</AllowUnsafeBlocks>
    <OutputType>Exe</OutputType>
  </PropertyGroup>
</Project>
`);
    execFileSync("dotnet", ["run", "--project", "Probe.csproj"], { cwd, timeout: 60000 });
}

test("the 16-bit formats round once including halfway cases", () => {
    run(["numbers/SmallFloat.cs"], `using System;
namespace Tsonic.Generated;
internal static class Probe {
    static int Main() {
        double mid = 1.00048828125;
        if (SmallFloat.ToHalf(mid) != (Half)1 || SmallFloat.ToHalf(Math.BitIncrement(mid)) <= (Half)1) return 1;
        if (SmallFloat.ToBFloat((1UL << 63) + (1UL << 55) + 1).Bits != 0x5f01) return 2;
        if (SmallFloat.ToBFloat(-0.0).Bits != 0x8000) return 3;
        for (int bits = 0; bits <= ushort.MaxValue; bits++) {
            Half h = BitConverter.UInt16BitsToHalf((ushort)bits);
            if (!Half.IsNaN(h) && BitConverter.HalfToUInt16Bits(SmallFloat.ToHalf((double)h)) != bits) return 4;
            BFloat b = new((ushort)bits);
            if (!double.IsNaN(b) && SmallFloat.ToBFloat((double)b).Bits != bits) return 5;
        }
        return 0;
    }
}`);
});

test("division, shifts and power use the selected width", () => {
    run(["numbers/Number.cs", "Fault.cs"], `namespace Tsonic.Generated;
static class Messages { internal const string ZeroDivisor = "zero", Overflow = "overflow", ShiftRange = "shift"; }
static class Probe {
    static int Main() {
        if (Number.Divide(int.MinValue, -1, false, false) != int.MinValue) return 1;
        if (Number.Divide(int.MinValue, -1, true, true) != 0) return 2;
        if (Number.Power((byte)2, 7, true) != 128) return 3;
        if (Number.Right((sbyte)-1, 4, true) != 15) return 4;
        try { Number.Left((sbyte)64, 1, true); return 5; } catch (Fault e) when (e.Message == "overflow") {}
        try { Number.Right(1, 32, true); return 6; } catch (Fault e) when (e.Message == "shift") {}
        try { Number.Divide(1, 0, false, false); return 7; } catch (Fault e) when (e.Message == "zero") {}
        return 0;
    }
}`);
});
