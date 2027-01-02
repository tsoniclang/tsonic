import type { RootCalls } from "../../tree/tree.js";
import type { Symbols } from "../types.js";
import { tagged } from "../code.js";
import { functionBase, functionCall } from "./callable.js";

export function frameMethod(symbols: Symbols, root: RootCalls): string[] {
    const executor = root.executor.isEmpty() ? "" : root.executor + " executor, ";
    const parameters = executor + "global::Tsonic.Runtime.Root root, bool independent";
    const invoke = symbols.passed(root.body, "poll, end, independent");
    const present = tagged(symbols, root.answer, root.present, "value.Value");
    const poll = `new global::System.Func<${root.answer.keyword}>(Poll)`;
    const end = "new global::System.Action(root.End)";
    const stop = symbols.field(root.rights.type.struct(), root.rights.stop);
    const wake = symbols.field(root.rights.type.struct(), root.rights.wake);
    const caller = symbols.executor.callable(root.rights.cancel) ? "executor" : "";
    const cancelled = `((${functionBase(symbols, root.rights.cancel)})action)`;
    const notified = `((${functionBase(symbols, root.rights.notify)})action)`;
    const cancel = `${caller.isEmpty() ? "static " : ""}action => ${functionCall(symbols, root.rights.cancel, cancelled, [], caller)}`;
    const notify = `static action => ${functionCall(symbols, root.rights.notify, notified, [], "")}`;
    return [
        `    internal static void AdmitRoot(${parameters})`,
        "    {",
        `        ${root.answer.keyword} Poll()`,
        "        {",
        "            bool? value = root.Poll();",
        `            return value.HasValue ? ${present} : default;`,
        "        }",
        `        var poll = Imported${root.poll}.From(${poll});`,
        `        var end = Imported${root.end}.From(${end});`,
        `        var rights = ${symbols.applied(root.body)}(${invoke});`,
        `        root.Install(rights.${stop}, ${cancel}, rights.${wake}, ${notify});`,
        "    }",
    ];
}
