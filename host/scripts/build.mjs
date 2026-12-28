import { build, targetInputs } from "@tsonic/host/build";

const root = new URL("../", import.meta.url);
await build({
    bootstrap: "sha512-/k8CRiofrOlihJ9TpxLUo8OscfWUnYDb1yuzSTvTWq/aNxQLVeQLLvVfzuDv4QuRqiTg6eDSTboIi6HM6rAT/A==",
    roots: ["src", "compiler", "scripts"],
    instance: "@tsonic/checked-program-reader",
    ...targetInputs(root),
    target: "src/index.ts",
    types: new URL("compiler/reader.d.ts", root)
});
