// Use the same callers with an already completed task. The numbers in a trace are the releases in order.
import assert from "node:assert/strict";

const examples = [
    // The two outer drops add ten each. Neither a hook nor a task stored in a map throws on close.
    ["releases/hooks:hooks-in-a-class", "clearBoth", 20],
    ["releases/tasks:tasks-in-a-map", "mapSetBoth", 20],
    // Replacement continues between the two drops. The handler that would yield 1 and 2 is unreachable.
    ["results/replaced-values:the-old-value-has-its-error-caught", "run", 191],
    ["releases/open-releases:sequence-goes-on-in-the-handler", "throws", 3],
    // Both drops run while the original error propagates. A returned value reaches its caller.
    ["releases/failed-releases:last-error", "scope", "body 11"],
    ["results/returned-before-handler:handler-that-returns", "run", 1],
    // Two finalizers before release at the caller. A return in a finalizer abandons the former result.
    ["releases/after-a-finalizer:arrow-double", "run", 241],
    ["results/returned-before-handler:finalizer-that-returns", "run", 213],
    // The sequence still throws on close. The ended task in its handler does not.
    ["results/several-lost-results:first-seq", "run", 123],
];

export function immediate(cases) {
    return examples.map(([key, call, gives]) => {
        const name = "failure/" + key;
        const row = cases.find(row => row.name === name);
        assert.ok(row?.content.turn, name);
        assert.ok(
            row.content.calls.some(entry => entry.call === call && !entry.with?.length && entry.gives !== gives),
            name,
        );
        const modules = [
            { instance: "app", module: "entry", logical: "entry.ts", text: row.content.source },
            {
                instance: "app",
                module: "turn",
                logical: "turn.ts",
                text: "export async function later(): Task<void> {}",
            },
        ];
        return { name, content: { modules, library: true, accepted: row.content.accepted, calls: [{ call, gives }] } };
    });
}
