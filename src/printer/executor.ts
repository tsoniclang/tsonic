import type { WaitEntries } from "../selection/executor.js";
import type { Tree } from "../tree/tree.js";
import { type Symbols, typeName } from "./types.js";

// The provider owns the representation. Only the open result is stored.
// Sleep transfers its list to Events, which consumes it on either exit.
export function installedWait(symbols: Symbols, tree: Tree, wait: WaitEntries): string | null {
    for (const row of tree.methods) {
        if (row.method !== wait.open.position) continue;
        const open = symbols.method(wait.open.position);
        const change = symbols.method(wait.change.position);
        const sleep = symbols.method(wait.sleep.position);
        const wake = symbols.method(wait.wake.position);
        const close = symbols.method(wait.close.position);
        const release = row.result.storage() ? "set.End();" : "set = default!;";
        const lines: string[] = [
            "namespace Tsonic.Generated;",
            "internal sealed class InstalledWait : DescriptorWait",
            "{",
            `    private ${typeName(row.result)} set = M0.${open}();`,
            `    public void Change(int fd, ulong read, ulong write) => M0.${change}(set, fd, read, write);`,
            `    public ListBlock<ulong, PlainItems<ulong>> Sleep(int milliseconds) => M0.${sleep}(set, milliseconds);`,
            `    public void Wake() => M0.${wake}(set);`,
            "    public void Dispose()",
            "    {",
            `        try { M0.${close}(set); }`,
            `        finally { ${release} }`,
            "    }",
            "}"
        ];
        return lines.join("\n") + "\n";
    }
    return null;
}
