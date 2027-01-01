import type { RootCalls } from "../../tree/tree.js";
import type { Symbols } from "../types.js";
import { tagged } from "../code.js";
import { withCaller } from "./executor.js";

export function frameMethod(symbols: Symbols, root: RootCalls): string[] {
    const binding = "global::Tsonic.Runtime.Binding";
    const executor = root.executor.isEmpty() ? "" : root.executor + " executor, ";
    const parameters = executor + "global::Tsonic.Runtime.Root root, bool independent";
    const invoke = withCaller(
        symbols.executor.caller,
        symbols.executor.methods.contains(root.body),
        "poll, end, independent",
    );
    const present = tagged(symbols, root.answer, root.present, "value.Value");
    const poll = `new global::System.Func<${root.answer.keyword}>(Poll)`;
    const end = "new global::System.Action(root.End)";
    const stop = symbols.field(root.rights.type.struct(), root.rights.stop);
    const wake = symbols.field(root.rights.type.struct(), root.rights.wake);
    const caller = symbols.executor.callable(root.rights.cancel);
    const cancel = `${caller ? "" : "static "}action => D${root.rights.cancel}(${withCaller(symbols.executor.caller, caller, "action")})`;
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
        `        var rights = ${symbols.qualified(root.body)}(${invoke});`,
        `        root.Install(rights.${stop}, ${cancel}, rights.${wake}, ${notify});`,
        "    }",
    ];
}
