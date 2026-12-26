import { formats, targetSources } from "./target-sources.mjs";

const input = { normalWrite: "None", failureWrite: "None", retained: false, callback: "Never", condition: "None", obligation: null };

// The released compiler knows a function without a body by the place of its declaration.
function released({ source, text, rules }) {
    const operations = [...text.matchAll(/^export declare function (\w+)/gm)].map(({ index, 1: name }) => ({
        start: index, parameters: rules[name].inputs.map(() => input), failure: "MayFail", affinity: "Independent", reentrant: false, obligation: null,
    }));
    return { source, text, operations, revision: "javascript-format-1" };
}

export const target = {
    bootstrap: "sha512-/k8CRiofrOlihJ9TpxLUo8OscfWUnYDb1yuzSTvTWq/aNxQLVeQLLvVfzuDv4QuRqiTg6eDSTboIi6HM6rAT/A==",
    roots: ["src", "compiler", "scripts"],
    instance: "@tsonic/rust",
    extend: (add, map) => targetSources((path, bytes, external) => add(path, bytes, external && released(external)), map),
    contracts: [released(formats())],
    target: "src/index.ts",
};
