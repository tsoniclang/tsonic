import type { Adapter } from "../tree/binding.js";
import type { PlainRow } from "../layout/plain.js";

// The standalone compilation has no application input. Only these five
// closed templates can reach the raw primitive output.
export function rawSource(adapters: Adapter[], layouts: PlainRow[]): string {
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
    if (methods.count === 0) return "";
    return "namespace Tsonic.Generated;\npublic static unsafe class RawStorage\n{\n" + methods.join("\n") + "\n}\n";
}

export function printPointer(lines: mut<string[]>, row: Adapter): void {
    if (row.name === "pointer.cast") {
        lines.add("        return new(a0.Address);");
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
        lines.add(`        if (a2 != 0) RawStorage.Copy(a1.Address, a0.Address, checked(a2 * ${layout}.Stride));`);
    } else if (row.name === "pointer.offset") {
        lines.add("        if (a1 == 0) return a0;");
        lines.add(`        return new(checked(a0.Address + (nint)a1 * (nint)${layout}.Stride));`);
    } else if (row.name === "pointer.read") {
        lines.add(`        return ${layout}.Read(a0.Address);`);
    } else if (row.name === "pointer.write") {
        lines.add(`        ${layout}.Write(a0.Address, a1);`);
    } else throw new Error("Missing pointer projection");
}
