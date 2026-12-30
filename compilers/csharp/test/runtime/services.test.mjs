import { resolve } from "node:path";
import { test } from "node:test";
import { run } from "./probe.mjs";

test("platform services preserve slot lifetimes, scoped failure order and host resources", () => {
    const root = process.env.TSONIC_LIBRARIES ?? "../../libs";
    const files = ["Allocation", "Diagnostics", "Hash", "Io", "Loop", "Threads"].map(name =>
        resolve(root, "platform/csharp/src/native", name + ".cs"),
    );
    run(["sharing/Bounded.cs", ...files, resolve("test/runtime/Services.cs")], "Services.Run();");
});

test("the UTF-8 count agrees with scalar widths even for an unpaired surrogate", () => {
    const root = process.env.TSONIC_LIBRARIES ?? "../../libs";
    const file = resolve(root, "platform/csharp/src/native/Text.cs");
    run(
        [file],
        String.raw`using System;
using System.Text;
using Tsonic.Platform;

foreach (string text in new[] { "", "aé海😀", "\ud800", "\udc00", "x\ud800😀\udc00y" })
{
    uint expected = 0;
    foreach (Rune scalar in text.EnumerateRunes())
    {
        expected += (uint)scalar.Utf8SequenceLength;
    }
    if (Text.utf8Length(text) != expected) throw new Exception("UTF-8 count");
}
`,
    );
});
