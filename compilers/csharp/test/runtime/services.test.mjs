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

test("one-unit scans stay inside borrowed ranges and return absolute offsets", () => {
    const root = process.env.TSONIC_LIBRARIES ?? "../../libs";
    run(
        [resolve(root, "platform/csharp/src/native/Text.cs")],
        String.raw`using System;
using Tsonic.Platform;
var text = "x!🌙a!x".AsSpan(1, 5);
if (Text.findUnit(text, "!", 0) != 0 || Text.findUnit(text, "!", 1) != 4 ||
    Text.findUnit(text, "x", 0) != null || Text.findUnit(text, "!", uint.MaxValue) != null ||
    Text.findUnit(text, "", 0) != null || Text.findUnit(text, "🌙", 0) != null ||
    Text.findUnit(text, "\udf19", 0) != null) throw new Exception("unit scan");
`,
    );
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
