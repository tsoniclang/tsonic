import type { Adapter } from "../../tree/binding.js";
import { printVector } from "./simd.js";
import { printPointer } from "../machine/pointer.js";
import { type Symbols, typeName } from "../types.js";
import { tagged } from "../code.js";
import { withCaller } from "./executor.js";

function suspend(symbols: Symbols, lines: mut<string[]>, row: Adapter): void {
    const subscription = row.subscription;
    if (subscription === null) {
        throw new Error("Missing selected subscription");
    }
    const action = row.delegates[0].type;
    const error = `value.Tag == 0 ? null : value.Data.${symbols.arm(row.values[0])}.Exception`;
    const question = tagged(
        symbols.arm(row.inputs.len() === 3 ? subscription.present : 0),
        subscription.question,
        row.inputs.len() === 3 ? subscription.present : 0,
        "a2",
    );
    const deliver = "global::Tsonic.Runtime.Binding.Import(signal)";
    const install = subscription.install;
    const args = withCaller(
        symbols.executor.caller,
        symbols.executor.methods.contains(install),
        `a0, a1, ${question}, ${deliver}`,
    );
    const stop = subscription.stop;
    const cancel = withCaller(symbols.executor.caller, symbols.executor.callable(stop), "stop");
    lines.push("        return global::Tsonic.Runtime.Registration.Start(resume => {");
    lines.push(`            var signal = new ${action}(value => resume(${error}));`);
    lines.push(`            return ${symbols.qualified(install)}(${args});`);
    lines.push(`        }, stop => D${stop}(${cancel}));`);
}

function hostFailure(lines: mut<string[]>, row: Adapter): void {
    lines.push(`        uint? kind = a0.Tag == ${row.values[0]}U ? a0.Read<uint>() : null;`);
    lines.push(`        int? number = a1.Tag == ${row.values[1]}U ? a1.Read<int>() : null;`);
    lines.push(
        `        global::Tsonic.Runtime.Text? code = a1.Tag == ${row.values[2]}U ? a1.Read<global::Tsonic.Runtime.Text>() : null;`,
    );
    lines.push("        throw global::Tsonic.Runtime.Fault.Host(kind, number, code, a2, a3);");
}

function body(symbols: Symbols, lines: mut<string[]>, row: Adapter): void {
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
    } else if (row.operation === "Background") {
        lines.push(`        return a0.Background(${symbols.admission()}).TakeStop();`);
    } else if (row.operation === "Suspend") {
        suspend(symbols, lines, row);
    } else if (row.operation === "IsLinux") {
        lines.push("        return global::System.OperatingSystem.IsLinux();");
    } else if (row.operation.startsWith("Vector")) {
        printVector(lines, row);
    } else {
        printPointer(lines, row);
    }
}

export function printRuntime(symbols: Symbols, lines: mut<string[]>, row: Adapter): void {
    let parameters: string[] = [];
    if (!row.executor.isEmpty()) {
        parameters.push(row.executor + " executor");
    }
    for (let i: uint32 = 0; i < row.inputs.len(); i += 1) {
        const input = row.inputs[i];
        parameters.push(`${input.mode}${typeName(input.type)} a${i}`);
    }
    lines.push(`    internal static ${typeName(row.result.type)} N${row.id}(${parameters.join(", ")})`);
    lines.push("    {");
    body(symbols, lines, row);
    lines.push("    }");
}
