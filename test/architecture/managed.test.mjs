import test from "node:test";
import assert from "node:assert/strict";
import { inspectManaged, inspectOutput, previous, remaining } from "./managed.mjs";

test("the remaining native access sites are exactly the recorded sites", () => {
    assert.deepEqual(remaining(), previous());
});

test("ordinary output rejects raw C# and library access even when the compiler allows it", () => {
    const reject = [
        "unsafe { }", "fixed (int* p = &n) {}", "delegate *<int> f;",
        "Unsafe.As<int, byte>(ref n)", "System.Runtime.InteropServices.NativeMemory.Free(p)",
        "using static System.Runtime.InteropServices.MemoryMarshal;",
        "using Alias = System.Runtime.InteropServices.CollectionsMarshal;",
        "using X = global::System.Runtime.InteropServices.Marshal;",
        "var h=GCHandle.Alloc(a);", "NativeLibrary.Load(name);", "[UnscopedRef]",
        "[LibraryImportAttribute(name)]", "[DllImport(name)]", "[UnmanagedCallersOnly]",
        "using Alias = System.Runtime.CompilerServices.\\u0055nsafe;",
        'var s = $"{Marshal.SizeOf(x)}";', "Unsafe /*...*/ .AsRef(x)"
    ];
    for (const input of reject) {
        assert.throws(() => inspectManaged("M0.cs", input), /forbidden/, input);
    }
    inspectManaged("M0.cs", '// unsafe\n/* Marshal */ const string text = "NativeMemory";');
    inspectManaged("M0.cs", 'int @unsafe = 1; var x = @"Unsafe.As";');
    inspectManaged("M0.cs", "ref int n = ref a[0]; n = checked(n+1);");
});

test("only an isolated Cdecl scalar bridge may carry the fixed entry name", () => {
    const stub = [
        '    [global::System.Runtime.InteropServices.UnmanagedCallersOnly(EntryPoint = "twice_i32",',
        '        CallConvs = new[] { typeof(global::System.Runtime.CompilerServices.CallConvCdecl) })]',
        '    public static int Symbol3(int v0) => F3(v0);'
    ].join("\n");
    const file = "generated/NativeSymbols.cs";
    inspectOutput(file, stub);
    assert.throws(() => inspectOutput("generated/M0.cs", stub), /forbidden/);
    for (const code of [stub.replace("Cdecl","Stdcall"), stub.replace("int v0","nint v0"),
        stub.replace("F3","F4"), stub + "\nunsafe { }", stub.replace("v0);","Unsafe.Read(v0));")]) {
        assert.throws(() => inspectOutput(file, code), /forbidden/);
    }
});
