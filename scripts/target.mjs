import { targetInputs } from "@tsonic/host/build";

const root = new URL("..", import.meta.url);

export const target = {
    bootstrap: "sha512-/k8CRiofrOlihJ9TpxLUo8OscfWUnYDb1yuzSTvTWq/aNxQLVeQLLvVfzuDv4QuRqiTg6eDSTboIi6HM6rAT/A==",
    roots: ["src", "compiler", "scripts"],
    instance: "@tsonic/mojo",
    ...targetInputs(root),
    target: "src/index.ts",
};
