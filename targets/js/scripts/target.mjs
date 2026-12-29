import { inputs } from "./platform/inputs.mjs";
import { targetInputs } from "@tsonic/host/build";

const root = new URL("..", import.meta.url);

export const target = {
    bootstrap: "sha512-/k8CRiofrOlihJ9TpxLUo8OscfWUnYDb1yuzSTvTWq/aNxQLVeQLLvVfzuDv4QuRqiTg6eDSTboIi6HM6rAT/A==",
    roots: inputs,
    instance: "@tsonic/javascript",
    ...targetInputs(root),
    today: targetInputs(root, false),
    target: "src/index.ts",
};
