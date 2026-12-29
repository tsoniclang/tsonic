// A library with functions and classes that say what they do with threads.
const external = (id, text, thread, inputs = []) => ({
    id,
    name: id,
    text: `export declare function ${id}${text};`,
    facts: { fails: false, thread, requires: "nothing", inputs },
});
const handle = (id, facts) => ({
    id,
    name: id,
    text: `export declare class ${id} implements Copy`,
    members: [],
    facts: { category: "handle", ...facts },
});
const items = [
    external("tied", "(): void", "program"),
    external("free", "(): void", "any"),
    external("apply", "(run: () => void): void", "any", [{ escapes: "no", calls: ["during"], accepts: "native" }]),
    external("keep", "(run: owned<() => void>): void", "any", [
        { keeps: true, calls: ["later", "repeated"], accepts: "native" },
    ]),
    handle("Handle", {}),
    handle("Sent", { sendable: true }),
    handle("Seen", { shareable: true }),
    handle("Both", { sendable: true, shareable: true }),
];

// A project of one module that can import the library as "native".
export function withLibrary(text, names) {
    const selected = Array.isArray(names) ? items.filter(row => names.includes(row.name)) : items;
    return {
        modules: [{ instance: "app", module: "entry", logical: "entry.ts", path: "src/entry.ts", text }],
        maps: [["app", "native", ["sys", "native"]]],
        library: true,
        ambient: { sys: ["lang:all"] },
        libraries: [{ instance: "sys", module: "native", native: "Native", content: "1", items: selected }],
    };
}
