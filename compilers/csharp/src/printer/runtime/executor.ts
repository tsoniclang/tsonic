import type { BrokerCalls } from "../../tree/binding.js";
import type { Tree } from "../../tree/tree.js";
import { type Symbols, typeName } from "../types.js";

// The checked entry owns registration. The queue only needs bindings
// to the selected functions and the type of the retained wake handle.
export function installedBroker(symbols: Symbols, tree: Tree, trigger: uint32, broker: BrokerCalls): string | null {
    let methods = new Set<uint32>();
    for (const row of tree.methods) {
        methods.add(row.method);
    }
    if (!methods.has(trigger)) {
        return "";
    }
    if (
        !methods.has(broker.wait) ||
        !methods.has(broker.wake) ||
        !methods.has(broker.cancel) ||
        !methods.has(broker.shutdown)
    ) {
        return null;
    }
    for (const row of tree.methods) {
        if (row.method !== broker.handle) {
            continue;
        }
        const handle = symbols.method(broker.handle);
        const result = typeName(row.result);
        const owner = symbols.fields.has(result) ? "global::Tsonic.Generated." + result : result;
        const wait = symbols.method(broker.wait);
        const wake = symbols.method(broker.wake);
        const cancel = symbols.method(broker.cancel);
        const shutdown = symbols.method(broker.shutdown);
        const release = row.result.storage() ? "if (installed) brokerHandle.End();" : "brokerHandle = default!;";
        let lines: string[] = [
            "#nullable enable",
            "namespace Tsonic.Runtime;",
            "internal sealed partial class Events",
            "{",
            `    private ${owner} brokerHandle = default!;`,
            "    partial void OpenDescriptors(ref bool installed)",
            "    {",
            `        brokerHandle = global::Tsonic.Generated.M0.${handle}();`,
            "        installed = true;",
            "    }",
            `    partial void WakeDescriptors() => global::Tsonic.Generated.M0.${wake}(brokerHandle);`,
            "    partial void WaitDescriptors(int timeout, uint depth, ref bool polled)",
            `        => polled = global::Tsonic.Generated.M0.${wait}(timeout, depth);`,
            "    partial void CloseDescriptors()",
            "    {",
            `        try { global::Tsonic.Generated.M0.${shutdown}(); }`,
            `        finally { ${release} }`,
            "    }",
            "}",
        ];
        for (const site of tree.adapters) {
            if (site.access !== "runtime" || site.name !== "io.acquire") {
                continue;
            }
            lines.add("internal sealed partial class LocalEndpoint");
            lines.add("{");
            lines.add("    partial void OnClose(ref global::System.Action? notify)");
            lines.add("    {");
            lines.add("        if (global::System.Threading.SynchronizationContext.Current is Loop loop)");
            lines.add(
                `            notify = () => loop.Events.Post(() => global::Tsonic.Generated.M0.${cancel}(Managed.Wrap(this)));`,
            );
            lines.add("    }");
            lines.add("}");
            break;
        }
        return lines.join("\n") + "\n";
    }
    return null;
}

export function installedOffer(symbols: Symbols, tree: Tree, owner: uint32, offer: uint32): string | null {
    let active = false;
    let bound = false;
    for (const row of tree.methods) {
        if (row.method === owner) {
            active = true;
        }
        if (row.method === offer) {
            bound = true;
        }
    }
    if (!active) {
        return "";
    }
    if (!bound) {
        return null;
    }
    const lines: string[] = [
        "#nullable enable",
        "namespace Tsonic.Runtime;",
        "internal sealed partial class Loop",
        "{",
        "    static partial void Dispatch(ErrorValue error, bool task, ref bool accepted)",
        "    {",
        `        global::Tsonic.Generated.M0.${symbols.method(offer)}(error, task);`,
        "        accepted = true;",
        "    }",
        "}",
    ];
    return lines.join("\n") + "\n";
}
