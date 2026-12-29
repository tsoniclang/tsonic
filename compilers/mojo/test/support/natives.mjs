// The functions of the native files in `test/programs`, as the reader of descriptions gives them.
const facts = { fails: false, reenters: false, thread: "any", requires: "nothing" };
const row = (module, name, parameters, link = name) => ({
    module,
    parameters: parameters.map(name => ({ name })),
    name,
    link: [module, "", link],
    looped: name !== "print",
    facts: { ...facts, inputs: Array(parameters.length).fill({ escapes: "no", keeps: false }) },
});

export const functions = [
    row("later", "choose", ["code"]),
    row("console", "print", ["text"], "line"),
    row("later", "print", ["text"], "line"),
    row("later", "sleep", ["milliseconds"]),
    row("later", "twice", ["value"]),
    row("later", "lost", []),
    row("later", "refused", []),
    row("later", "never", []),
    row("later", "fail", ["milliseconds"]),
];
