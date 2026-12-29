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
    lines.push("        return global::Tsonic.Runtime.Registration.Start(resume => {");
    lines.push(`            var signal = new ${action}(value => resume(${error}));`);
    lines.push(`            try { ${callback(row, 0)}(a0, global::Tsonic.Runtime.Binding.Import(signal)); }`);
    lines.push("            finally { a0.End(); }");
    lines.push(`        }, () => ${callback(row, 1)}(a1),`);
    if (row.inputs.len() === 3) {
        lines.push(`        () => ${callback(row, 2)}(a2),`);
        lines.push("        () => { try { a2.End(); } finally { a1.End(); } });");
    } else {
        lines.push("        null, () => a1.End());");
    }
}

function hostFailure(lines: mut<string[]>, row: Adapter): void {
    lines.push(`        uint? kind = a0.Tag == ${row.values[0]}U ? a0.Read<uint>() : null;`);
    lines.push(`        int? number = a1.Tag == ${row.values[1]}U ? a1.Read<int>() : null;`);
    lines.push(
        `        global::Tsonic.Runtime.Text? code = a1.Tag == ${row.values[2]}U ? a1.Read<global::Tsonic.Runtime.Text>() : null;`,
    );
    lines.push("        throw global::Tsonic.Runtime.Fault.Host(kind, number, code, a2, a3);");
}

function body(lines: mut<string[]>, row: Adapter): void {
    if (row.operation === "ListCreate" || row.operation === "ArrayCreate") {
        const extent = row.result.extent;
        if (row.operation === "ArrayCreate" && extent === null) {
            throw new Error("Missing closed array extent");
        }
        const size = extent === null ? "a0" : `${extent}U`;
        lines.push(`        return ${row.result.type.keyword}.Create(${size});`);
    } else if (row.operation === "HostFault") {
        hostFailure(lines, row);
    } else if (row.operation === "ClaimFault") {
        lines.push("        ref bool offered = ref a0.Exception.Offered;");
        lines.push("        if (offered) { return false; }");
        lines.push("        offered = true;");
        lines.push("        return true;");
    } else if (row.operation === "Suspend") {
        suspend(lines, row);
    } else if (row.operation === "Report") {
        lines.push("        global::Tsonic.Runtime.Loop.Current.Report(a0.Exception);");
    } else if (row.operation === "IsLinux") {
        lines.push("        return global::System.OperatingSystem.IsLinux();");
    } else {
        printPointer(lines, row);
    }
}

export function printRuntime(lines: mut<string[]>, row: Adapter): void {
    let parameters: string[] = [];
    if (!row.executor.isEmpty()) {
        parameters.push(row.executor + " __executor");
    }
    for (let i: uint32 = 0; i < row.inputs.len(); i += 1) {
        const input = row.inputs[i];
        parameters.push(`${input.mode}${typeName(input.type)} a${i}`);
    }
    lines.push(`    private static ${typeName(row.result.type)} N${row.id}(${parameters.join(", ")})`);
    lines.push("    {");
    body(lines, row);
    lines.push("    }");
}
