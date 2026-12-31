// Use the same callers with an already completed task. The numbers in a trace are the releases in order.
import assert from "node:assert/strict";

// The other eight completed-task checks live with their installed programs.
export function immediate(cases) {
    const name = "failure/releases/open-releases:sequence-goes-on-in-the-handler";
    const call = "throws";
    const gives = 3;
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
    const { ambient, accepted } = row.content;
    return [{ name, content: { modules, ambient, library: true, accepted, calls: [{ call, gives }] } }];
}
