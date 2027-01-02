import test from "node:test";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { host, root } from "../../build/command-package.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { decisions, verifyDecisions, pending, shrink, inspectManaged, inspectOutput, remaining } from "./managed.mjs";

test("the ordinary printer and runtime have no native access sites except the checked places of ForeignValue and Maybe", () => {
    // The C# compiler checks the lifetime of both references. Claude and Ada A-3441.
    const file = "runtime/storage/ForeignValue.cs";
    // The places of the item of a struct, and the null reference of an absent read loan. Claude and Ada A-4163.
    const maybe = "runtime/collections/Maybe.cs";
    assert.deepEqual(remaining(), [
        maybe + "\t[UnscopedRef]",
        maybe + "\t[UnscopedRef]",
        maybe + "\t[UnscopedRef]",
        maybe + "\tinternal static bool Is<T>(in T value) => Unsafe.IsNullRef(in value);",
        maybe + "\tinternal static ref readonly T Of<T>() => ref Unsafe.NullRef<T>();",
        maybe + "\treturn ref Unsafe.NullRef<T>();",
        file + "\t[UnscopedRef] internal readonly ref readonly T Read => ref item;",
        file + "\t[UnscopedRef] internal ref T Value => ref item;",
    ]);
});

test("only the checked lease may access a borrowed descriptor", () => {
    const file = "libs/platform/csharp/src/native/Io.cs";
    const source = readFileSync(new URL("../../../../" + file, import.meta.url), "utf8");
    const inventory = JSON.parse(readFileSync(new URL("pending-handles.json", import.meta.url), "utf8"));
    const calls = pending(true)[file];
    assert.equal(calls.length, 4);
    assert.deepEqual(calls, inventory[file]);
    for (const path of ["generated/Endpoint.cs", "runtime/storage/Endpoint.cs", file]) {
        assert.throws(() => inspectOutput(path, source), /forbidden/);
    }
    for (const name of ["DangerousAddRef", "DangerousGetHandle", "DangerousRelease"]) {
        const call = "handle." + name + "();";
        assert.throws(() => inspectManaged("main.cs", call), /forbidden/);
        assert.throws(() => shrink(inventory, { [file]: [...calls, call] }), /unapproved/);
        assert.throws(() => shrink(inventory, { "other.cs": calls }), /unapproved/);
    }
});

test("ordinary output rejects raw C# and library access even when the compiler allows it", () => {
    const reject = [
        "unsafe { }",
        "fixed (int* p = &n) {}",
        "delegate *<int> f;",
        "Unsafe.As<int, byte>(ref n)",
        "System.Runtime.InteropServices.NativeMemory.Free(p)",
        "using static System.Runtime.InteropServices.MemoryMarshal;",
        "using Alias = System.Runtime.InteropServices.CollectionsMarshal;",
        "using X = global::System.Runtime.InteropServices.Marshal;",
        "var h=GCHandle.Alloc(a);",
        "NativeLibrary.Load(name);",
        "[UnscopedRef]",
        "[LibraryImportAttribute(name)]",
        "[DllImport(name)]",
        "[UnmanagedCallersOnly]",
        "using Alias = System.Runtime.CompilerServices.\\u0055nsafe;",
        'var s = $"{Marshal.SizeOf(x)}";',
        "Unsafe /*...*/ .AsRef(x)",
    ];
    for (const input of reject) {
        assert.throws(() => inspectManaged("main.cs", input), /forbidden/, input);
    }
    inspectManaged("main.cs", '// unsafe\n/* Marshal */ const string text = "NativeMemory";');
    inspectManaged("main.cs", "var value = new Fixed(1, 2);");
    inspectManaged("main.cs", 'int @unsafe = 1; var x = @"Unsafe.As"; main.@fixed(ref n);');
    inspectManaged("main.cs", "ref int n = ref a[0]; n = checked(n+1);");
});

test("only an isolated Cdecl scalar bridge may carry the fixed entry name", () => {
    const stub = [
        '    [global::System.Runtime.InteropServices.UnmanagedCallersOnly(EntryPoint = "twice_i32",',
        "        CallConvs = new[] { typeof(global::System.Runtime.CompilerServices.CallConvCdecl) })]",
        "    public static int Symbol3(int n) => global::App.Main.Twice(n);",
    ].join("\n");
    const file = "generated/NativeSymbols.cs";
    const expected = { entry: "twice_i32", owner: "global::App.Main", method: "Twice" };
    inspectOutput(file, stub, expected);
    assert.throws(() => inspectOutput(file, stub), /forbidden/);
    assert.throws(() => inspectOutput("generated/main.cs", stub), /forbidden/);
    for (const code of [
        stub.replace("Cdecl", "Stdcall"),
        stub.replace("int n", "nint n"),
        stub.replace("Main.Twice", "Main.Other"),
        stub.replace("Main.Twice", "Other.Twice"),
        stub.replace("global::App.Main.Twice", "F3"),
        stub.replace("twice_i32", "twice_i64"),
        stub.replace("n);", "other);"),
        stub + "\n" + stub,
        stub + "\nunsafe { }",
        stub.replace("n);", "Unsafe.Read(n));"),
    ]) {
        assert.throws(() => inspectOutput(file, code, expected), /forbidden/);
    }
});

test("the signed C# import decisions confer no additional ordinary sites", () => {
    verifyDecisions();
    verifyDecisions(null);
    const text = decisions.toReversed().join("\n");
    verifyDecisions(text);
    assert.throws(() => verifyDecisions(text + "\n| C# | other | any |"), /site proofs/);
    assert.throws(() => verifyDecisions(decisions.slice(1).join("\n")), /site proofs/);
    assert.throws(() => verifyDecisions(text.replace(decisions[0], decisions[1])), /site proofs/);
    assert.throws(() => verifyDecisions(text.replace("proven spans", "all spans")), /site proofs/);
});

test("the outstanding package list can only shrink", () => {
    for (const [name, handles] of [
        ["pending.json", false],
        ["pending-handles.json", true],
    ]) {
        const prior = readFileSync(new URL(name, import.meta.url), "utf8");
        const next = shrink(JSON.parse(prior), pending(handles));
        assert.ok(next === prior, "Remove obsolete rows from test/architecture/" + name);
    }
    assert.throws(() => shrink({ "a": ["unsafe"] }, { "a": ["unsafe", "unsafe"] }), /unapproved/);
    assert.throws(() => shrink({ "a": ["unsafe"] }, { "b": ["unsafe"] }), /unapproved/);
});

test("native files require core approval or an unchanged replacement entry", async () => {
    const source = pathToFileURL(join(host, "test/architecture/native-files.mjs"));
    const { checkNativeFiles } = await import(source);
    const inputs = JSON.parse(readFileSync(new URL("./native.json", import.meta.url), "utf8"));
    checkNativeFiles(root, inputs.approved, inputs.remaining);
});

test("only the selected package image may declare an exact foreign call", () => {
    const library = "libts_" + "b".repeat(64) + ".so";
    const source = [
        "namespace Tsonic.Generated;",
        "internal static partial class CompilerServices",
        "{",
        "    [global::System.Runtime.InteropServices.DefaultDllImportSearchPaths(global::System.Runtime.InteropServices.DllImportSearchPath.AssemblyDirectory)]",
        `    [global::System.Runtime.InteropServices.DllImport("${library}", EntryPoint = "read_bytes", ExactSpelling = true, CallingConvention = global::System.Runtime.InteropServices.CallingConvention.Winapi)]`,
        "    private static extern uint Foreign9(in byte a0, ulong a1, ref byte a2);",
        "}",
        "",
    ].join("\n");
    const file = "generated/ForeignCalls.cs";
    inspectOutput(file, source);
    inspectOutput(file, source.replace(".so", ".dylib"));
    const header = "// <auto-generated/>\n#nullable enable\n";
    inspectOutput(file, header + source);
    assert.throws(() => inspectOutput(file, header + "using System;\n" + source), /forbidden/);
    assert.throws(() => inspectOutput(file, header + "#nullable disable warnings\n" + source), /forbidden/);
    assert.throws(
        () =>
            inspectOutput(
                file,
                "// <auto-generated/>\n#nullable enable annotations\n#nullable disable warnings\n" + source,
            ),
        /forbidden/,
    );
    assert.throws(() => inspectOutput("generated/main.cs", source), /forbidden/);
    for (const [from, to] of [
        [library, "libc"],
        ["Winapi", "Cdecl"],
        ["read_bytes", "a.b"],
        ["ref byte", "ref int"],
        ["uint", "nint"],
        ["a2", "a3"],
        ["true", "false"],
        ["AssemblyDirectory", "System32"],
        ["}", "void More() {}\n}"],
    ]) {
        assert.throws(() => inspectOutput(file, source.replace(from, to)), /forbidden/);
    }
});
