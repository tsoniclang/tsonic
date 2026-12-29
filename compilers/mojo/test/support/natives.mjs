// The functions of the native files in `test/programs`, as the reader of descriptions gives them.
const facts = { fails: false, reenters: false, thread: "any", requires: "nothing" };
const row = (module, name, inputs, link = name) => ({
    module,
    id: module + "#" + name,
    name,
    link: [module, "", link],
    looped: name !== "print",
    facts: { ...facts, inputs: Array(inputs).fill({ escapes: "no", keeps: false }) },
});

export const functions = [
    row("later", "choose", 1),
    row("console", "print", 1, "line"),
    row("later", "print", 1, "line"),
    row("later", "sleep", 1),
    row("later", "twice", 1),
    row("later", "lost", 0),
    row("later", "refused", 0),
    row("later", "never", 0),
    row("later", "fail", 1),
];
