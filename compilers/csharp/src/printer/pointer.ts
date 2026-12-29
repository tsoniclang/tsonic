import { typeName } from "./types.js";
import type { Adapter, PlainRow } from "../tree/binding.js";

// Part 6 §21 keeps the native pointer signature in the isolated unit.
// Application methods use only addresses and managed origins.
export function rawSource(adapters: Adapter[], layouts: PlainRow[], compare: boolean): string {
    let roles = new Set<string>();
    for (const row of adapters) {
        if (row.access === "runtime") {
            roles.insert(row.operation);
        }
    }
    let methods: string[] = [];
    if (roles.contains("CopyPrefix")) {
        methods.push(
            "    public static void Copy(nint source, nint target, nuint bytes) => global::System.Runtime.InteropServices.NativeMemory.Copy((void*)source, (void*)target, bytes);",
        );
    }
    let read = false;
    let write = false;
    for (const row of layouts) {
        if (row.leaf && row.read) {
            read = true;
        }
        if (row.leaf && row.write) {
            write = true;
        }
    }
    if (read) {
        methods.push("    public static T Load<T>(nint address) where T : unmanaged => *(T*)address;");
    }
    if (write) {
        methods.push(
            "    public static void Store<T>(nint address, T value) where T : unmanaged => *(T*)address = value;",
        );
    }
    let native = false;
    for (const row of adapters) {
        if (row.access === "raw") {
            native = true;
        }
    }
    if (roles.contains("Pin") && (compare || read || write || native || roles.contains("CopyPrefix"))) {
        methods.push("    public static nint Address(global::System.Buffers.MemoryHandle pin) => (nint)pin.Pointer;");
    }
    for (const row of adapters) {
        if (row.access === "raw") {
            methods.push(rawBridge(row));
        }
    }
    if (methods.len() === 0) {
        return "";
    }
    return "namespace Tsonic.Generated;\npublic static unsafe class RawStorage\n{\n" + methods.join("\n") + "\n}\n";
}

function pin(lines: mut<string[]>, operand: string, index: uint32): void {
    lines.push(`        using var pin${index} = ${operand}Pin();`);
}

function location(operand: string, index: uint32): string {
    return `checked(RawStorage.Address(pin${index}) + ${operand}Address)`;
}

export function addressType(lines: mut<string[]>, origin: string, compare: boolean): void {
    const views = !origin.isEmpty();
    const pinType = "global::System.Func<global::System.Buffers.MemoryHandle>?";
    const input = views ? `, ${pinType} pin = null` : "";
    lines.push(`internal readonly struct RawAddress<T>(global::System.IntPtr address${input})`);
    lines.push("{");
    lines.push("    internal readonly global::System.IntPtr Address = address;");
    if (views) {
        lines.push(`    internal readonly ${pinType} Source = pin;`);

        lines.push(`    internal global::System.Buffers.MemoryHandle Pin() => Source?.Invoke() ?? default;`);
    }
    if (!views) {
        lines.push("    internal bool Same(RawAddress<T> other) => Address == other.Address;");
    } else if (compare) {
        lines.push("    internal bool Same(RawAddress<T> other)");
        lines.push("    {");
        pin(lines, "", 0);
        pin(lines, "other.", 1);
        lines.push(`        return ${location("", 0)} == ${location("other.", 1)};`);
        lines.push("    }");
    }
    lines.push("}");
}

export function printPointer(lines: mut<string[]>, row: Adapter): void {
    if (row.operation === "Pin") {
        lines.push("        return new(0, a0.Range().Pin);");
        return;
    }
    const origin = !row.pointerOrigin.isEmpty() ? ", a0.Source" : "";
    if (row.operation === "CastAddress") {
        lines.push(`        return new(a0.Address${origin});`);
        return;
    }
    const layout = `RawLayouts.L${row.values[0]}`;
    if (row.operation === "CopyPrefix") {
        lines.push("        if (a2 == 0) return;");
        if (!row.pointerOrigin.isEmpty()) {
            pin(lines, "a0.", 0);
            pin(lines, "a1.", 1);
        }
        const source = !row.pointerOrigin.isEmpty() ? location("a1.", 1) : "a1.Address";
        const target = !row.pointerOrigin.isEmpty() ? location("a0.", 0) : "a0.Address";
        lines.push(`        RawStorage.Copy(${source}, ${target}, checked(a2 * ${layout}.Stride));`);
    } else if (row.operation === "Offset") {
        lines.push("        if (a1 == 0) return a0;");
        lines.push(`        return new(checked(a0.Address + (nint)a1 * (nint)${layout}.Stride)${origin});`);
    } else if (row.operation === "Load" || row.operation === "Store") {
        if (!row.pointerOrigin.isEmpty()) {
            pin(lines, "a0.", 0);
        }
        const at = !row.pointerOrigin.isEmpty() ? location("a0.", 0) : "a0.Address";
        if (row.operation === "Load") {
            lines.push(`        return ${layout}.Read(${at});`);
        } else {
            lines.push(`        ${layout}.Write(${at}, a1);`);
        }
    } else {
        throw new Error("Missing pointer projection");
    }
}

function rawBridge(row: Adapter): string {
    let parameters: string[] = [];
    let inputs: string[] = [];
    for (let i: uint32 = 0; i < row.inputs.len(); i += 1) {
        const value = row.inputs[i];
        const scalar = value.scalar.keyword;
        parameters.push((value.conversion === "Pointer" ? "nint" : scalar) + ` a${i}`);
        inputs.push(value.conversion === "Pointer" ? `(${scalar}*)a${i}` : `a${i}`);
    }
    const output = row.result.conversion === "Pointer" ? "nint" : row.result.scalar.keyword;
    const cast = row.result.conversion === "Pointer" ? "(nint)" : "";
    return `    public static ${output} Call${row.id}(${parameters.join(", ")}) => ${cast}${row.name}(${inputs.join(", ")});`;
}

export function printRawCall(lines: mut<string[]>, row: Adapter): void {
    let parameters: string[] = [];
    let inputs: string[] = [];
    let pins: string[] = [];
    for (let i: uint32 = 0; i < row.inputs.len(); i += 1) {
        const value = row.inputs[i];
        parameters.push(`${value.mode}${typeName(value.type)} a${i}`);
        const operand = `a${i}.`;
        if (value.conversion !== "Pointer") {
            inputs.push(`a${i}`);
        } else if (row.pointerOrigin.isEmpty()) {
            inputs.push(operand + "Address");
        } else {
            pin(pins, operand, i);
            inputs.push(location(operand, i));
        }
    }
    const output = typeName(row.result.type);
    lines.push(`    private static ${output} N${row.id}(${parameters.join(", ")})`);
    lines.push("    {");
    for (const line of pins) {
        lines.push(line);
    }
    const call = `RawStorage.Call${row.id}(${inputs.join(", ")})`;
    const expression = row.result.conversion === "Pointer" ? `new(${call})` : call;
    lines.push("        " + (output === "void" ? "" : "return ") + expression + ";");
    lines.push("    }");
}
