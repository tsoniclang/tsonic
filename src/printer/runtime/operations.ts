import type { Adapter } from "../../tree/binding.js";
import { printPointer } from "../pointer.js";
import { printEndpoint } from "./endpoint.js";
import { typeName } from "../types.js";

function callback(row: Adapter, index: uint32): string {
    const id = row.inputs[index].callback;
    if (id === null) throw new Error("Missing checked runtime callback");
    return `D${id}`;
}

function sharePolicy(row: Adapter): string {
    const type = row.result.type;
    return type.retained ? `StoredItems<${type.keyword}>` : `PlainItems<${type.keyword}>`;
}

export function processCells(rows: Adapter[]): string {
    let lines: string[] = ["namespace Tsonic.Generated;\nusing global::Tsonic.Runtime;", "internal static class ProcessCells", "{"];
    let seen = new Set<uint32>();
    for (const row of rows) {
        if (row.access !== "runtime" || row.name !== "process.slot") continue;
        const id = row.values[0];
        if (!seen.add(id)) continue;
        const type = row.result.type.keyword;
        lines.add(`    internal static class S${id}`);
        lines.add("    {");
        lines.add("        private static object gate = new();");
        lines.add("        private static bool published;");
        lines.add(`        private static ${type} owner;`);
        lines.add(`        internal static ${type} Get(global::System.Func<${type}> create)`);
        lines.add("        {");
        lines.add('            if (global::System.Threading.Monitor.IsEntered(gate)) throw new global::Tsonic.Runtime.Fault("Recursive process slot creation");');
        lines.add("            var value = global::System.Threading.LazyInitializer.EnsureInitialized(ref owner, ref published, ref gate, create);");
        lines.add(`            return ${sharePolicy(row)}.Copy(value);`);
        lines.add("        }");
        lines.add("    }");
    }
    lines.add("}");
    return lines.join("\n") + "\n";
}

function slot(lines: mut<string[]>, row: Adapter): void {
    const result = row.result.type;
    const output = result.keyword;
    const policy = sharePolicy(row);
    const create = `${callback(row, 0)}(a0)`;
    const make = result.retained ? `${output}.Create(${create}, ${result.cross})` : `new ${output}(${create})`;
    lines.add("        try {");
    const id = row.values[0];
    const call = row.name === "process.slot" ? `ProcessCells.S${id}.Get(` : `global::Tsonic.Runtime.Loop.Current.Slots.Get<${output}, ${policy}>(${id}U, `;
    lines.add(`            return ${call}() => ${make});`);
    lines.add("        } finally { a0.End(); }");
}

function suspend(lines: mut<string[]>, row: Adapter): void {
    const action = row.delegates[0].type;
    const error = `value.Tag == 0 ? null : value.Data.a${row.values[0]}.Exception`;
    lines.add("        return global::Tsonic.Runtime.Registration.Start(resume => {");
    lines.add(`            var signal = new ${action}(value => resume(${error}));`);
    lines.add(`            try { ${callback(row, 0)}(a0, global::Tsonic.Runtime.Binding.Import(signal)); }`);
    lines.add("            finally { a0.End(); }");
    lines.add(`        }, () => ${callback(row, 1)}(a1),`);
    if (row.inputs.count === 3) {
        lines.add(`        () => ${callback(row, 2)}(a2),`);
        lines.add("        () => { try { a2.End(); } finally { a1.End(); } });");
    } else {
        lines.add("        null, () => a1.End());");
    }
}

function microtask(lines: mut<string[]>, row: Adapter): void {
    lines.add("        try {");
    lines.add("            global::Tsonic.Runtime.Loop.Current.Events.Microtask(() => {");
    lines.add(`                try { ${callback(row, 0)}(a0); }`);
    lines.add("                finally { a0.End(); }");
    lines.add("            });");
    lines.add("        } catch { a0.End(); throw; }");
}

function hostFailure(lines: mut<string[]>, row: Adapter): void {
    lines.add(`        uint? kind = a0.Tag == ${row.values[0]}U ? a0.Read<uint>() : null;`);
    lines.add(`        int? number = a1.Tag == ${row.values[1]}U ? a1.Read<int>() : null;`);
    lines.add(`        global::Tsonic.Runtime.Text? code = a1.Tag == ${row.values[2]}U ? a1.Read<global::Tsonic.Runtime.Text>() : null;`);
    lines.add("        throw global::Tsonic.Runtime.Fault.Host(kind, number, code, a2, a3);");
}

// The checked input owns the environment. Entry claims its invocation
// and release together, even if submission fails or the wait is closed.
function worker(lines: mut<string[]>, row: Adapter): void {
    const part = row.result.taskPart;
    if (part === null) throw new Error("Missing worker result type");
    const empty = part.keyword === "void";
    const owner = row.result.workerOwner;
    if (row.name === "thread.join") {
        const take = empty ? "" : "return ";
        lines.add(`        try { ${take}a0.As<${owner}>().Join(); }`);
        lines.add("        finally { a0.End(); }");
        return;
    }
    const call = `${callback(row, 0)}(a0);`;
    const job = empty ? `() => { ${call} return default; }` : `() => ${callback(row, 0)}(a0)`;
    const args = `${job}, () => a0.End()`;
    const output = row.result.type.keyword;
    if (row.name === "thread.spawn")
        lines.add(`        return ${output}.Create(${owner}.Start(${args}));`);
    else lines.add(`        return ${owner}.Start<${output}>(${args}, ${output}.Queue);`);
}

function body(lines: mut<string[]>, row: Adapter): void {
    if (row.name === "memory.list" || row.name === "memory.array") {
        const extent = row.result.extent;
        if (row.name === "memory.array" && extent === null) throw new Error("Missing closed array extent");
        const size = extent === null ? "a0" : `${extent}U`;
        lines.add(`        return ${row.result.type.keyword}.Create(${size});`);
        return;
    }
    if (row.name.startsWith("io.")) return printEndpoint(lines, row);
    if (row.name.startsWith("pointer.")) return printPointer(lines, row);
    if (row.name === "failure.host") return hostFailure(lines, row);
    if (row.name === "failure.claim") {
        lines.add("        ref bool offered = ref a0.Exception.Offered;");
        lines.add("        if (offered) return false;");
        lines.add("        offered = true;");
        lines.add("        return true;");
        return;
    }
    if (row.name === "failure.detail") {
        lines.add("        return a0.Exception.Detail;");
        return;
    }
    if (row.name === "failure.damaged") {
        lines.add("        global::System.Environment.FailFast(global::Tsonic.Runtime.Text.Export(a0));");
        return;
    }
    if (row.name === "loop.slot" || row.name === "process.slot") return slot(lines, row);
    if (row.name === "task.microtask") return microtask(lines, row);
    if (row.name === "task.suspend") return suspend(lines, row);
    if (row.name === "task.spawn" || row.name.startsWith("thread.")) return worker(lines, row);
    if (row.name === "task.background") lines.add("        return global::Tsonic.Runtime.Binding.Import(a0.StartBackground());");
    else if (row.name === "task.uncaught") lines.add("        global::Tsonic.Runtime.Loop.Current.Report(a0.Exception);");
    else if (row.name === "timer.start") lines.add("        return global::Tsonic.Runtime.Loop.Current.Events.Schedule(a0, a1);");
    else if (row.name === "loop.idle") lines.add("        return global::Tsonic.Runtime.Loop.Current.Events.IdleNanoseconds();");
    else if (row.name === "diagnostics.stack") lines.add("        return global::Tsonic.Runtime.Text.Import(global::System.Environment.StackTrace);");
    else if (row.name === "target.linux") lines.add("        return global::System.OperatingSystem.IsLinux();");
    else throw new Error("Missing runtime projection");
}

export function printRuntime(lines: mut<string[]>, row: Adapter): void {
    let parameters: string[] = [];
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        const input = row.inputs[i];
        parameters.add(`${input.mode}${typeName(input.type)} a${i}`);
    }
    lines.add(`    private static ${typeName(row.result.type)} N${row.id}(${parameters.join(", ")})`);
    lines.add("    {");
    body(lines, row);
    lines.add("    }");
}
