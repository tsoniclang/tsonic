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

test("ordinal scans stay inside borrowed ranges and return absolute offsets", () => {
    const root = process.env.TSONIC_LIBRARIES ?? "../../libs";
    run(
        [resolve(root, "platform/csharp/src/native/Text.cs")],
        String.raw`using System;
using Tsonic.Platform;
var text = "x!🌙a!x".AsSpan(1, 5);
if (Text.findUnits(text, "!", 0) != 0 || Text.findUnits(text, "!", 1) != 4 ||
    Text.findUnits(text, "x", 0) != null || Text.findUnits(text, "!", uint.MaxValue) != null ||
    Text.findUnits(text, "", 5) != 5 || Text.findUnits(text, "🌙", 0) != 1 ||
    Text.findUnits(text, "🌙a", 1) != 1 || Text.findUnits(text, "a!", 2) != null ||
    Text.findUnits(text, "a!", 3) != 3 || Text.findUnits(text, "", 2) != null ||
    Text.findUnits(text, "\udf19", 0) != null) throw new Exception("unit scan");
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

test("text order compares scalars on borrowed UTF-16 ranges", () => {
    const root = process.env.TSONIC_LIBRARIES ?? "../../libs";
    run(
        [resolve(root, "platform/csharp/src/native/Text.cs")],
        String.raw`using System;
using Tsonic.Platform;
static void Ordered(string a, string b) {
    var x = ("z" + a + "!").AsSpan(1, a.Length);
    var y = ("a" + b + "?").AsSpan(1, b.Length);
    if (Text.compareScalars(x, y) != -1 || Text.compareScalars(y, x) != 1 ||
        Text.compareScalars(x, a.AsSpan()) != 0) throw new Exception("scalar order");
}
var origin = "ababa".AsSpan();
if (Text.compareScalars(origin, origin) != 0 ||
    Text.compareScalars(origin[..3], origin[2..]) != 0 ||
    Text.compareScalars(origin[..3], origin[1..4]) != -1 ||
    Text.compareScalars(origin[..3], origin) != -1) throw new Exception("span identity");
Ordered("", "a");
Ordered("x🌙", "x🌙z");
Ordered("p\uE000", "p\U00010000");
Ordered("p\U000103ff", "p\U00010400");
Ordered("p\U00010000", "p\U00010001");
Ordered("p\u00E9", "p\uFFFF");
`,
    );
});
