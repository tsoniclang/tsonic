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
