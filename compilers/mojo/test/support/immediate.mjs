// Use the same callers with an already completed task. The numbers in a trace are the releases in order.
import assert from "node:assert/strict";

// The other eight completed-task checks live with their installed programs.
const examples = [["releases/open-releases:sequence-goes-on-in-the-handler", "throws", 3]];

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
