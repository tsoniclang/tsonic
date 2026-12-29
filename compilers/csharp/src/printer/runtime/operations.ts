import {
    roleMemoryArray,
    roleMemoryList,
    roleTaskSuspend,
    roleTaskUncaught,
    roleTargetLinux,
    roleFailureClaim,
    roleFailureHost,
} from "@source/facts";
import type { Adapter } from "../../tree/binding.js";
import { printPointer } from "../pointer.js";
import { typeName } from "../types.js";

function callback(row: Adapter, index: uint32): string {
    const id = row.inputs[index].callback;
    if (id === null) {
        throw new Error("Missing checked runtime callback");
    }
    return `D${id}`;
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

function hostFailure(lines: mut<string[]>, row: Adapter): void {
    lines.add(`        uint? kind = a0.Tag == ${row.values[0]}U ? a0.Read<uint>() : null;`);
    lines.add(`        int? number = a1.Tag == ${row.values[1]}U ? a1.Read<int>() : null;`);
    lines.add(
        `        global::Tsonic.Runtime.Text? code = a1.Tag == ${row.values[2]}U ? a1.Read<global::Tsonic.Runtime.Text>() : null;`,
    );
    lines.add("        throw global::Tsonic.Runtime.Fault.Host(kind, number, code, a2, a3);");
}

function body(lines: mut<string[]>, row: Adapter): void {
    const role = row.role;
    if (roleMemoryList.same(role) || roleMemoryArray.same(role)) {
        const extent = row.result.extent;
        if (roleMemoryArray.same(role) && extent === null) {
            throw new Error("Missing closed array extent");
        }
        const size = extent === null ? "a0" : `${extent}U`;
        lines.add(`        return ${row.result.type.keyword}.Create(${size});`);
    } else if (roleFailureHost.same(role)) {
        hostFailure(lines, row);
    } else if (roleFailureClaim.same(role)) {
        lines.add("        ref bool offered = ref a0.Exception.Offered;");
        lines.add("        if (offered) { return false; }");
        lines.add("        offered = true;");
        lines.add("        return true;");
    } else if (roleTaskSuspend.same(role)) {
        suspend(lines, row);
    } else if (roleTaskUncaught.same(role)) {
        lines.add("        global::Tsonic.Runtime.Loop.Current.Report(a0.Exception);");
    } else if (roleTargetLinux.same(role)) {
        lines.add("        return global::System.OperatingSystem.IsLinux();");
    } else {
        printPointer(lines, row);
    }
}

export function printRuntime(lines: mut<string[]>, row: Adapter): void {
    let parameters: string[] = [];
    if (!row.executor.isEmpty) {
        parameters.add(row.executor + " __executor");
    }
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        const input = row.inputs[i];
        parameters.add(`${input.mode}${typeName(input.type)} a${i}`);
    }
    lines.add(`    private static ${typeName(row.result.type)} N${row.id}(${parameters.join(", ")})`);
    lines.add("    {");
    body(lines, row);
    lines.add("    }");
}
