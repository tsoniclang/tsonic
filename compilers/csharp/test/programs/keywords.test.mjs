import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { engine } from "../support/adapter.mjs";
import { sdkProject } from "../support/project.mjs";
import { temporaryDirectory } from "../support/temporary.mjs";

// https://learn.microsoft.com/dotnet/csharp/language-reference/keywords/
// The last four compiler intrinsics are reserved tokens in Roslyn as well.
const reserved = (
    "@abstract @as @base @bool @break @byte @case @catch @char @checked @class @const @continue @decimal @default @delegate @do @double " +
    "@else @enum @event @explicit @extern @false @finally @fixed @float @for @foreach @goto @if @implicit @in @int @interface @internal " +
    "@is @lock @long @namespace @new @null @object @operator @out @override @params @private @protected @public @readonly @ref @return " +
    "@sbyte @sealed @short @sizeof @stackalloc @static @string @struct @switch @this @throw @true @try @typeof @uint @ulong @unchecked " +
    "@unsafe @ushort @using @virtual @void @volatile @while @__arglist @__makeref @__reftype @__refvalue"
).split(" ");
const contextual = (
    "add allows alias and ascending args async await by closed descending dynamic equals extension field file from get " +
    "global group init into join let managed nameof nint not notnull nuint on or orderby partial record remove required safe " +
    "scoped select set unmanaged union value var when where with yield"
).split(" ");

test("C# keyword files, types, fields, functions, parameters and locals compile and retain their names", async () => {
    const api = await engine();
    const cwd = temporaryDirectory("keyword coverage ");
    sdkProject(cwd);
    const calls = [];
    for (const expected of [...reserved, ...contextual]) {
        const word = expected.startsWith("@") ? expected.slice(1) : expected;
        const type = api.className(word);
        const member = api.valueName(word);
        assert.equal(member, expected);
        assert.equal(
            type,
            ["closed", "extension", "file", "record", "required", "scoped"].includes(word) ? "@" + word : member,
        );
        const space = "Keyword" + calls.length;
        writeFileSync(
            join(cwd, word + ".cs"),
            `namespace ${space}
{
    public class ${type} {}
    public struct Fields { public int ${member}; }
    public static class Functions
    {
        public static int ${member}(Fields input) => input.${member};
        public static int Read(int ${member}) => ${member};
        public static int Run()
        {
            int ${member} = 17;
            Fields fields = new Fields { ${member} = Read(${member}) };
            if (typeof(${type}).Name != "${word}") throw new System.Exception();
            return Functions.${member}(fields);
        }
    }
}
`,
        );
        calls.push(`if (${space}.Functions.Run() != 17) throw new System.Exception("${word}");`);
    }
    writeFileSync(join(cwd, "Program.cs"), calls.join("\n"));
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", "--disable-build-servers"], {
        cwd,
        stdio: "inherit",
        timeout: 90000,
    });
});
