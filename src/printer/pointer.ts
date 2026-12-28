import type { Adapter } from "../tree/binding.js";
import type { PlainRow } from "../tree/binding.js";

// The standalone compilation has no application input. Only these six
// closed templates can reach the raw primitive output.
export function rawSource(adapters: Adapter[], layouts: PlainRow[], compare: boolean): string {
    let roles = new Set<string>();
    for (const row of adapters) if (row.access === "runtime") roles.add(row.name);
    let methods: string[] = [];
    if (roles.has("pointer.heapAllocate")) {
        methods.add("    public static nint Allocate(nuint bytes) => (nint)global::System.Runtime.InteropServices.NativeMemory.Alloc(bytes);");
    }
    if (roles.has("pointer.freeBlock")) {
        methods.add("    public static void Free(nint address) => global::System.Runtime.InteropServices.NativeMemory.Free((void*)address);");
    }
    if (roles.has("pointer.copyPrefix")) {
        methods.add("    public static void Copy(nint source, nint target, nuint bytes) => global::System.Runtime.InteropServices.NativeMemory.Copy((void*)source, (void*)target, bytes);");
    }
    let read = false;
    let write = false;
    for (const row of layouts) {
        if (row.leaf && row.read) read = true;
        if (row.leaf && row.write) write = true;
    }
    if (read) methods.add("    public static T Load<T>(nint address) where T : unmanaged => *(T*)address;");
    if (write) methods.add("    public static void Store<T>(nint address, T value) where T : unmanaged => *(T*)address = value;");
    if (roles.has("pointer.address") && (compare || read || write || roles.has("pointer.copyPrefix"))) {
        methods.add("    public static nint Address(global::System.Buffers.MemoryHandle pin) => (nint)pin.Pointer;");
    }
    if (methods.count === 0) return "";
    return "namespace Tsonic.Generated;\npublic static unsafe class RawStorage\n{\n" + methods.join("\n") + "\n}\n";
}

// A managed origin is a method group over the exact Memory<T> view.
// Only an actual use obtains an interior address. A raw heap address
// needs no pin and has a zero base in this calculation.
function pin(lines: mut<string[]>, operand: string, index: uint32): void {
    lines.add(`        using var pin${index} = ${operand}Pin?.Invoke() ?? default;`);
}

function location(operand: string, index: uint32): string {
    return `checked(RawStorage.Address(pin${index}) + ${operand}Address)`;
}

export function addressType(lines: mut<string[]>, views: boolean, compare: boolean): void {
    const pinType = "global::System.Func<global::System.Buffers.MemoryHandle>?";
    const input = views ? `, ${pinType} pin = null` : "";
    lines.add(`internal readonly struct RawAddress<T>(global::System.IntPtr address${input})`);
    lines.add("{");
    lines.add("    internal readonly global::System.IntPtr Address = address;");
    if (views) lines.add(`    internal readonly ${pinType} Pin = pin;`);
    if (!views) lines.add("    internal bool Same(RawAddress<T> other) => Address == other.Address;");
    else if (compare) {
        lines.add("    internal bool Same(RawAddress<T> other)");
        lines.add("    {");
        pin(lines, "", 0);
        pin(lines, "other.", 1);
        lines.add(`        return ${location("", 0)} == ${location("other.", 1)};`);
        lines.add("    }");
    }
    lines.add("}");
}

export function printPointer(lines: mut<string[]>, row: Adapter): void {
    if (row.name === "pointer.address") {
        lines.add("        return new(0, a0.Range().Pin);");
        return;
    }
    const origin = row.managedPointer ? ", a0.Pin" : "";
    if (row.name === "pointer.cast") {
        lines.add(`        return new(a0.Address${origin});`);
        return;
    }
    const layout = `RawLayouts.L${row.values[0]}`;
    if (row.name === "pointer.heapAllocate") {
        lines.add("        if (a0 == 0) return default;");
        lines.add(`        try { return new(RawStorage.Allocate(checked(a0 * ${layout}.Stride))); }`);
        lines.add('        catch (global::System.OverflowException) { throw new Fault("Allocation size overflow"); }');
        lines.add('        catch (global::System.OutOfMemoryException) { throw new Fault("Allocation failed"); }');
    } else if (row.name === "pointer.freeBlock") {
        lines.add("        if (a1 != 0) RawStorage.Free(a0.Address);");
    } else if (row.name === "pointer.copyPrefix") {
        lines.add("        if (a2 == 0) return;");
        if (row.managedPointer) {
            pin(lines, "a0.", 0);
            pin(lines, "a1.", 1);
        }
        const source = row.managedPointer ? location("a1.", 1) : "a1.Address";
        const target = row.managedPointer ? location("a0.", 0) : "a0.Address";
        lines.add(`        RawStorage.Copy(${source}, ${target}, checked(a2 * ${layout}.Stride));`);
    } else if (row.name === "pointer.offset") {
        lines.add("        if (a1 == 0) return a0;");
        lines.add(`        return new(checked(a0.Address + (nint)a1 * (nint)${layout}.Stride)${origin});`);
    } else if (row.name === "pointer.read" || row.name === "pointer.write") {
        if (row.managedPointer) pin(lines, "a0.", 0);
        const at = row.managedPointer ? location("a0.", 0) : "a0.Address";
        if (row.name === "pointer.read") lines.add(`        return ${layout}.Read(${at});`);
        else lines.add(`        ${layout}.Write(${at}, a1);`);
    } else throw new Error("Missing pointer projection");
}
