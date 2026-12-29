import { typeName } from "./types.js";
import type { Addressed } from "../layout/address.js";
import type { Adapter, PlainRow } from "../tree/binding.js";

// Part 6 §21 keeps the native pointer signature in the isolated unit.
// Application methods use only addresses and managed origins.
export function rawSource(adapters: Adapter[], layouts: PlainRow[], compare: boolean): string {
    let roles = new Set<string>();
    for (const row of adapters) {
        if (row.access === "runtime") {
            roles.add(row.name);
        }
    }
    let methods: string[] = [];
    if (roles.has("pointer.heapAllocate")) {
        methods.add(
            "    public static nint Allocate(nuint bytes) => (nint)global::System.Runtime.InteropServices.NativeMemory.Alloc(bytes);",
        );
    }
    if (roles.has("pointer.freeBlock")) {
        methods.add(
            "    public static void Free(nint address) => global::System.Runtime.InteropServices.NativeMemory.Free((void*)address);",
        );
    }
    if (roles.has("pointer.copyPrefix")) {
        methods.add(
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
        methods.add("    public static T Load<T>(nint address) where T : unmanaged => *(T*)address;");
    }
    if (write) {
        methods.add(
            "    public static void Store<T>(nint address, T value) where T : unmanaged => *(T*)address = value;",
        );
    }
    let native = false;
    for (const row of adapters) {
        if (row.access === "raw") {
            native = true;
        }
    }
    if (roles.has("pointer.address") && (compare || read || write || native || roles.has("pointer.copyPrefix"))) {
        methods.add("    public static nint Address(global::System.Buffers.MemoryHandle pin) => (nint)pin.Pointer;");
    }
    for (const row of adapters) {
        if (row.access === "raw") {
            methods.add(rawBridge(row));
        }
    }
    if (roles.has("pointer.view") || roles.has("pointer.edit")) {
        methods.add(rawRegion());
        if (roles.has("pointer.address")) {
            methods.add(rawOrigin());
            methods.add(rawWindow());
        }
    }
    if (methods.count === 0) {
        return "";
    }
    return "namespace Tsonic.Generated;\npublic static unsafe class RawStorage\n{\n" + methods.join("\n") + "\n}\n";
}

// LLD 10 §7. These complete templates are pinned along with the leaf
// primitives. Only the allocator owns the allocation.
function rawRegion(): string {
    return `    public static global::System.Memory<T> View<T>(nint at, int count, nuint stride, uint alignment) where T : unmanaged
    {
        if (count == 0) return default;
        if (count < 0 || at == 0 || (nuint)sizeof(T) != stride || (nuint)at % alignment != 0)
            throw new global::System.ArgumentOutOfRangeException();
        _ = checked(at + (nint)count * sizeof(T));
        return new Region<T>(at, count).Memory;
    }

    private sealed class Region<T>(nint at, int count) : global::System.Buffers.MemoryManager<T> where T : unmanaged
    {
        public override global::System.Span<T> GetSpan() => new((void*)at, count);
        public override global::System.Buffers.MemoryHandle Pin(int elementIndex = 0)
        {
            if ((uint)elementIndex > (uint)count) throw new global::System.ArgumentOutOfRangeException();
            return new((void*)checked(at + (nint)elementIndex * sizeof(T)));
        }
        public override void Unpin() {}
        protected override void Dispose(bool disposing) {}
    }`;
}

// Each pin has its own lease. Copies of MemoryHandle share that lease.
function rawOrigin(): string {
    return `    public abstract class Origin
    {
        public abstract global::System.Buffers.MemoryHandle Pin();
        internal abstract global::System.Span<byte> Bytes();

        internal global::System.Buffers.MemoryHandle Hold(nint offset)
        {
            var handle = Pin();
            try { return new Lease(handle).At(offset); }
            catch { handle.Dispose(); throw; }
        }

        private sealed class Lease(global::System.Buffers.MemoryHandle handle) : global::System.Buffers.IPinnable
        {
            private int released;
            internal global::System.Buffers.MemoryHandle At(nint offset) =>
                new((void*)checked((nint)handle.Pointer + offset), default, this);
            public global::System.Buffers.MemoryHandle Pin(int elementIndex) => throw new global::System.NotSupportedException();
            public void Unpin()
            {
                if (global::System.Threading.Interlocked.Exchange(ref released, 1) == 0) handle.Dispose();
            }
        }
    }

    public sealed class Managed<S>(global::System.Memory<S> memory) : Origin where S : unmanaged
    {
        public override global::System.Buffers.MemoryHandle Pin() => memory.Pin();
        internal override global::System.Span<byte> Bytes() =>
            global::System.Runtime.InteropServices.MemoryMarshal.AsBytes(memory.Span);
    }`;
}

function rawWindow(): string {
    return `    public static global::System.Memory<T> View<T>(nint at, int count, nuint stride, uint alignment, Origin? source) where T : unmanaged
    {
        if (source is null) return View<T>(at, count, stride, alignment);
        if (count == 0) return default;
        int start = checked((int)at);
        if (count < 0 || start < 0 || (nuint)sizeof(T) != stride || (uint)start % alignment != 0)
            throw new global::System.ArgumentOutOfRangeException();
        int size = checked(count * sizeof(T));
        if (checked(start + size) > source.Bytes().Length) throw new global::System.ArgumentOutOfRangeException();
        return new Window<T>(source, start, size).Memory;
    }

    private sealed class Window<T>(Origin source, int start, int size) : global::System.Buffers.MemoryManager<T> where T : unmanaged
    {
        public override global::System.Span<T> GetSpan() =>
            global::System.Runtime.InteropServices.MemoryMarshal.Cast<byte,T>(source.Bytes().Slice(start, size));
        public override global::System.Buffers.MemoryHandle Pin(int elementIndex = 0)
        {
            if ((uint)elementIndex > (uint)(size / sizeof(T))) throw new global::System.ArgumentOutOfRangeException();
            return source.Hold(checked(start + elementIndex * sizeof(T)));
        }
        public override void Unpin() {}
        protected override void Dispose(bool disposing) {}
    }`;
}

function pin(lines: mut<string[]>, operand: string, index: uint32): void {
    lines.add(`        using var pin${index} = ${operand}Pin();`);
}

function location(operand: string, index: uint32): string {
    return `checked(RawStorage.Address(pin${index}) + ${operand}Address)`;
}

export function addressType(lines: mut<string[]>, access: Addressed, compare: boolean): void {
    const views = access.elements.count !== 0;
    const pinType =
        access.origin === "Memory" ? "RawStorage.Origin?" : "global::System.Func<global::System.Buffers.MemoryHandle>?";
    const input = views ? `, ${pinType} pin = null` : "";
    lines.add(`internal readonly struct RawAddress<T>(global::System.IntPtr address${input})`);
    lines.add("{");
    lines.add("    internal readonly global::System.IntPtr Address = address;");
    if (views) {
        lines.add(`    internal readonly ${pinType} Source = pin;`);
        const acquire = access.origin === "Memory" ? "Pin" : "Invoke";
        lines.add(`    internal global::System.Buffers.MemoryHandle Pin() => Source?.${acquire}() ?? default;`);
    }
    if (!views) {
        lines.add("    internal bool Same(RawAddress<T> other) => Address == other.Address;");
    } else if (compare) {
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
        if (row.pointerOrigin === "Memory") {
            const element = row.inputs[0].type.viewItem;
            lines.add(`        return new(0, new RawStorage.Managed<${element}>(a0.Range()));`);
        } else {
            lines.add("        return new(0, a0.Range().Pin);");
        }
        return;
    }
    const origin = !row.pointerOrigin.isEmpty ? ", a0.Source" : "";
    if (row.name === "pointer.cast") {
        lines.add(`        return new(a0.Address${origin});`);
        return;
    }
    const layout = `RawLayouts.L${row.values[0]}`;
    if (row.name === "pointer.view" || row.name === "pointer.edit") {
        const count = row.name === "pointer.view" ? "a1" : "a2";
        const at =
            row.name === "pointer.view" ? "a0.Address" : `checked(a0.Address + (nint)a1 * (nint)${layout}.Stride)`;
        const result = row.result.type;
        lines.add(`        if (${count} == 0) return default;`);
        lines.add(
            `        var range = RawStorage.View<${result.viewItem}>(${at}, checked((int)${count}), ${layout}.Stride, ${layout}.Alignment${origin});`,
        );
        lines.add(`        return ${result.keyword}.Restore(range);`);
    } else if (row.name === "pointer.heapAllocate") {
        lines.add("        if (a0 == 0) return default;");
        lines.add(`        try { return new(RawStorage.Allocate(checked(a0 * ${layout}.Stride))); }`);
        lines.add('        catch (global::System.OverflowException) { throw new Fault("Allocation size overflow"); }');
        lines.add('        catch (global::System.OutOfMemoryException) { throw new Fault("Allocation failed"); }');
    } else if (row.name === "pointer.freeBlock") {
        lines.add("        if (a1 != 0) RawStorage.Free(a0.Address);");
    } else if (row.name === "pointer.copyPrefix") {
        lines.add("        if (a2 == 0) return;");
        if (!row.pointerOrigin.isEmpty) {
            pin(lines, "a0.", 0);
            pin(lines, "a1.", 1);
        }
        const source = !row.pointerOrigin.isEmpty ? location("a1.", 1) : "a1.Address";
        const target = !row.pointerOrigin.isEmpty ? location("a0.", 0) : "a0.Address";
        lines.add(`        RawStorage.Copy(${source}, ${target}, checked(a2 * ${layout}.Stride));`);
    } else if (row.name === "pointer.offset") {
        lines.add("        if (a1 == 0) return a0;");
        lines.add(`        return new(checked(a0.Address + (nint)a1 * (nint)${layout}.Stride)${origin});`);
    } else if (row.name === "pointer.read" || row.name === "pointer.write") {
        if (!row.pointerOrigin.isEmpty) {
            pin(lines, "a0.", 0);
        }
        const at = !row.pointerOrigin.isEmpty ? location("a0.", 0) : "a0.Address";
        if (row.name === "pointer.read") {
            lines.add(`        return ${layout}.Read(${at});`);
        } else {
            lines.add(`        ${layout}.Write(${at}, a1);`);
        }
    } else {
        throw new Error("Missing pointer projection");
    }
}

function rawBridge(row: Adapter): string {
    let parameters: string[] = [];
    let inputs: string[] = [];
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        const value = row.inputs[i];
        const scalar = value.scalar.keyword;
        parameters.add((value.conversion === "Pointer" ? "nint" : scalar) + ` a${i}`);
        inputs.add(value.conversion === "Pointer" ? `(${scalar}*)a${i}` : `a${i}`);
    }
    const output = row.result.conversion === "Pointer" ? "nint" : row.result.scalar.keyword;
    const cast = row.result.conversion === "Pointer" ? "(nint)" : "";
    return `    public static ${output} Call${row.id}(${parameters.join(", ")}) => ${cast}${row.name}(${inputs.join(", ")});`;
}

export function printRawCall(lines: mut<string[]>, row: Adapter): void {
    let parameters: string[] = [];
    let inputs: string[] = [];
    let pins: string[] = [];
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        const value = row.inputs[i];
        parameters.add(`${value.mode}${typeName(value.type)} a${i}`);
        const operand = `a${i}.`;
        if (value.conversion !== "Pointer") {
            inputs.add(`a${i}`);
        } else if (row.pointerOrigin.isEmpty) {
            inputs.add(operand + "Address");
        } else {
            pin(pins, operand, i);
            inputs.add(location(operand, i));
        }
    }
    const output = typeName(row.result.type);
    lines.add(`    private static ${output} N${row.id}(${parameters.join(", ")})`);
    lines.add("    {");
    for (const line of pins) {
        lines.add(line);
    }
    const call = `RawStorage.Call${row.id}(${inputs.join(", ")})`;
    const expression = row.result.conversion === "Pointer" ? `new(${call})` : call;
    lines.add("        " + (output === "void" ? "" : "return ") + expression + ";");
    lines.add("    }");
}
