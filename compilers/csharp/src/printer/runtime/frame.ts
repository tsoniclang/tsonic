import type { RootCalls } from "../../tree/tree.js";
import type { Symbols } from "../types.js";
import { tagged } from "../code.js";
import { withCaller } from "./executor.js";

// The managed worker has no package identity. Only this closed call knows
// the executor and the physical fields of the driver's two rights.
export function admission(symbols: Symbols): string {
    const root = symbols.root;
    if (root === null) {
        throw new Error("Missing selected pending frame");
    }
    return root.executor.isEmpty()
        ? "M0.AdmitRoot"
        : "(root, independent) => M0.AdmitRoot(__executor, root, independent)";
}

export function frameMethod(symbols: Symbols, root: RootCalls): string[] {
    const binding = "global::Tsonic.Runtime.Binding";
    const executor = root.executor.isEmpty() ? "" : root.executor + " __executor, ";
    const parameters = executor + "global::Tsonic.Runtime.Root root, bool independent";
    const invoke = withCaller(!root.executor.isEmpty(), "poll, end, independent");
    const present = tagged(root.answer, root.present, "value.Value");
    const poll = `new global::System.Func<${root.answer.keyword}>(Poll)`;
    const end = "new global::System.Action(root.End)";
    const stop = symbols.field(root.rights.name, root.rights.stop);
    const wake = symbols.field(root.rights.name, root.rights.wake);
    const caller = symbols.executor.callable(root.rights.cancel);
    const cancel = `${caller ? "" : "static "}action => D${root.rights.cancel}(${withCaller(caller, "action")})`;
    const notify = `static action => D${root.rights.notify}(action)`;
    return [
        `    internal static void AdmitRoot(${parameters})`,
        "    {",
        `        ${root.answer.keyword} Poll()`,
        "        {",
        "            bool? value = root.Poll();",
        `            return value.HasValue ? ${present} : default;`,
        "        }",
        `        var poll = ${binding}.Import(${poll});`,
        `        var end = ${binding}.Import(${end});`,
        `        var rights = M0.${symbols.method(root.body)}(${invoke});`,
        `        root.Install(rights.${stop}, ${cancel}, rights.${wake}, ${notify});`,
        "    }",
    ];
}
