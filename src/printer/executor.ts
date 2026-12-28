import type { BrokerEntries } from "../selection/executor.js";
import type { Tree } from "../tree/tree.js";
import { type Symbols, typeName } from "./types.js";

// The checked entry owns registration. The queue only needs bindings
// to the selected functions and the type of the retained wake handle.
export function installedBroker(symbols: Symbols, tree: Tree, broker: BrokerEntries): string | null {
    let methods = new Set<uint32>();
    for (const row of tree.methods) methods.add(row.method);
    if (!methods.has(broker.readyWhile.position)) return "";
    if (!methods.has(broker.wait.position) || !methods.has(broker.wake.position) ||
        !methods.has(broker.cancel.position) || !methods.has(broker.shutdown.position)) return null;
    for (const row of tree.methods) {
        if (row.method !== broker.handle.position) continue;
        const handle = symbols.method(broker.handle.position);
        const wait = symbols.method(broker.wait.position);
        const wake = symbols.method(broker.wake.position);
        const cancel = symbols.method(broker.cancel.position);
        const shutdown = symbols.method(broker.shutdown.position);
        const release = row.result.storage() ? "if (installed) brokerHandle.End();" : "brokerHandle = default!;";
        let lines: string[] = [
            "#nullable enable",
            "namespace Tsonic.Generated;",
            "internal sealed partial class Events",
            "{",
            `    private ${typeName(row.result)} brokerHandle = default!;`,
            "    partial void OpenDescriptors(ref bool installed)",
            "    {",
            `        brokerHandle = M0.${handle}();`,
            "        installed = true;",
            "    }",
            `    partial void WakeDescriptors() => M0.${wake}(brokerHandle);`,
            "    partial void WaitDescriptors(int timeout, uint depth, ref bool polled)",
            `        => polled = M0.${wait}(timeout, depth);`,
            "    partial void CloseDescriptors()",
            "    {",
            `        try { M0.${shutdown}(); }`,
            `        finally { ${release} }`,
            "    }",
            "}"
        ];
        for (const site of tree.adapters) {
            if (site.access !== "runtime" || site.name !== "io.acquire") continue;
            lines.add("internal sealed partial class LocalEndpoint");
            lines.add("{");
            lines.add("    partial void OnClose(ref global::System.Action? notify)");
            lines.add("    {");
            lines.add("        if (global::System.Threading.SynchronizationContext.Current is Loop loop)");
            lines.add(`            notify = () => loop.Events.Post(() => M0.${cancel}(Managed.Wrap(this)));`);
            lines.add("    }");
            lines.add("}");
            break;
        }
        return lines.join("\n") + "\n";
    }
    return null;
}
