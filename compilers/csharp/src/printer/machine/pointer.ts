import { typeName } from "../types.js";
import type { Adapter, PlainRow } from "../../tree/binding.js";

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
    let ranges = false;
    let retained = false;
    for (const row of adapters) {
        if (row.access === "raw") {
            native = true;
            ranges = ranges || row.pointerOrigin === "Range";
            retained = retained || row.retainedRange;
        }
    }
    if (roles.contains("Pin") && (compare || read || write || native || roles.contains("CopyPrefix"))) {
        methods.push("    public static nint Address(global::System.Buffers.MemoryHandle pin) => (nint)pin.Pointer;");
    }
    if (ranges) {
        methods.push(originTemplate());
    }
    if (retained) {
        methods.push(heapTemplate());
        if (ranges) {
            methods.push(recastTemplate());
        }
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

function originTemplate(): string {
    const rows: string[] = [
        "    public abstract class Source",
        "    {",
        "        private protected Source() { }",
        "        public abstract global::System.Buffers.MemoryHandle Pin();",
        "        internal abstract nint ByteLength { get; }",
        "        internal abstract global::System.Span<U> Window<U>(nint offset, int length) where U : unmanaged;",
        "    }",
        "    private sealed class Original<T>(global::System.Memory<T> memory) : Source where T : unmanaged",
        "    {",
        "        internal readonly global::System.Memory<T> Values = memory;",
        "        public override global::System.Buffers.MemoryHandle Pin() => Values.Pin();",
        "        internal override nint ByteLength => checked((nint)Values.Length * sizeof(T));",
        "        internal override global::System.Span<U> Window<U>(nint offset, int length)",
        "        {",
        "            int first = checked((int)(offset / sizeof(T)));",
        "            int rest = (int)(offset % sizeof(T));",
        "            nint size = checked((nint)length * sizeof(U));",
        "            int last = checked((int)((offset + size - 1) / sizeof(T)) + 1);",
        "            var window = Values.Span.Slice(first, last - first);",
        "            if (rest % sizeof(U) == 0)",
        "            {",
        "                return global::System.Runtime.InteropServices.MemoryMarshal.Cast<T, U>(window).Slice(rest / sizeof(U), length);",
        "            }",
        "            var bytes = global::System.Runtime.InteropServices.MemoryMarshal.AsBytes(window).Slice(rest, checked((int)size));",
        "            return global::System.Runtime.InteropServices.MemoryMarshal.Cast<byte, U>(bytes);",
        "        }",
        "    }",
        "    public static Source Keep<T>(global::System.Memory<T> memory) where T : unmanaged => new Original<T>(memory);",
        "    private static int Length<T>(Source owner, nint offset, uint count) where T : unmanaged",
        "    {",
        "        nint extent = owner.ByteLength;",
        "        if (offset < 0 || offset > extent || checked((nint)count * sizeof(T)) > extent - offset)",
        "        {",
        "            throw new global::System.ArgumentOutOfRangeException(nameof(count));",
        "        }",
        "        return checked((int)count);",
        "    }",
        "    public static global::System.Span<T> Project<T>(Source owner, nint offset, uint count) where T : unmanaged",
        "    {",
        "        int length = Length<T>(owner, offset, count);",
        "        if (length == 0) { return default; }",
        "        if (owner is Original<T> source && offset % sizeof(T) == 0)",
        "        {",
        "            return source.Values.Span.Slice(checked((int)(offset / sizeof(T))), length);",
        "        }",
        "        return owner.Window<T>(offset, length);",
        "    }",
    ];
    return rows.join("\n");
}

function heapTemplate(): string {
    const rows: string[] = [
        "    private sealed class Borrowed<T>(nint address, int length) : global::System.Buffers.MemoryManager<T> where T : unmanaged",
        "    {",
        "        public override global::System.Span<T> GetSpan() => new((void*)address, length);",
        "        public override global::System.Buffers.MemoryHandle Pin(int index = 0)",
        "        {",
        "            if (index < 0 || index > length) { throw new global::System.ArgumentOutOfRangeException(nameof(index)); }",
        "            return new((void*)checked(address + (nint)index * sizeof(T)));",
        "        }",
        "        public override void Unpin() { }",
        "        protected override void Dispose(bool disposing) { }",
        "    }",
        "    public static global::System.Memory<T> Heap<T>(nint address, int length) where T : unmanaged",
        "    {",
        "        _ = checked(address + (nint)length * sizeof(T));",
        "        return new Borrowed<T>(address, length).Memory;",
        "    }",
    ];
    return rows.join("\n");
}

function recastTemplate(): string {
    const rows: string[] = [
        "    private sealed class Lease : global::System.Buffers.IPinnable",
        "    {",
        "        private global::System.Buffers.MemoryHandle original;",
        "        private int released;",
        "        public global::System.Buffers.MemoryHandle Pin(int elementIndex) => throw new global::System.NotSupportedException();",
        "        internal global::System.Buffers.MemoryHandle Acquire(Source owner, nint offset)",
        "        {",
        "            original = owner.Pin();",
        "            try",
        "            {",
        "                return new((void*)checked((nint)original.Pointer + offset), default, this);",
        "            }",
        "            catch",
        "            {",
        "                Unpin();",
        "                throw;",
        "            }",
        "        }",
        "        public void Unpin()",
        "        {",
        "            if (global::System.Threading.Interlocked.Exchange(ref released, 1) == 0) { original.Dispose(); }",
        "        }",
        "    }",
        "    private sealed class Recast<T>(Source owner, nint offset, uint count) : global::System.Buffers.MemoryManager<T> where T : unmanaged",
        "    {",
        "        public override global::System.Span<T> GetSpan() => Project<T>(owner, offset, count);",
        "        public override global::System.Buffers.MemoryHandle Pin(int index = 0)",
        "        {",
        "            if (index < 0 || (uint)index > count) { throw new global::System.ArgumentOutOfRangeException(nameof(index)); }",
        "            return new Lease().Acquire(owner, checked(offset + (nint)index * sizeof(T)));",
        "        }",
        "        public override void Unpin() { }",
        "        protected override void Dispose(bool disposing) { }",
        "    }",
        "    public static global::System.Memory<T> Managed<T>(Source owner, nint offset, uint count) where T : unmanaged",
        "    {",
        "        int length = Length<T>(owner, offset, count);",
        "        if (owner is Original<T> source && offset % sizeof(T) == 0)",
        "        {",
        "            return source.Values.Slice(checked((int)(offset / sizeof(T))), length);",
        "        }",
        "        return new Recast<T>(owner, offset, count).Memory;",
        "    }",
    ];
    return rows.join("\n");
}

function pin(lines: mut<string[]>, operand: string, index: uint32): void {
    lines.push(`        using var pin${index} = ${operand}Pin();`);
}

function location(operand: string, index: uint32): string {
    return `checked(RawStorage.Address(pin${index}) + ${operand}Address)`;
}

export function addressType(lines: mut<string[]>, origin: string, compare: boolean): void {
    const views = !origin.isEmpty();
    const pinType =
        origin === "Range" ? "RawStorage.Source?" : "global::System.Func<global::System.Buffers.MemoryHandle>?";
    const input = views ? `, ${pinType} pin = null` : "";
    lines.push(`internal struct RawAddress<T>(global::System.IntPtr address${input})`);
    lines.push("{");
    // An atomic word of a pointer changes the address in its place.
    lines.push("    internal global::System.IntPtr Address = address;");
    if (views) {
        lines.push(`    internal readonly ${pinType} Source = pin;`);

        const invoke = origin === "Range" ? "Pin" : "Invoke";
        lines.push(
            `    internal readonly global::System.Buffers.MemoryHandle Pin() => Source?.${invoke}() ?? default;`,
        );
    }
    if (!views) {
        lines.push("    internal readonly bool Same(RawAddress<T> other) => Address == other.Address;");
    } else if (compare) {
        lines.push("    internal readonly bool Same(RawAddress<T> other)");
        lines.push("    {");
        pin(lines, "", 0);
        pin(lines, "other.", 1);
        lines.push(`        return ${location("", 0)} == ${location("other.", 1)};`);
        lines.push("    }");
    }
    lines.push("}");
}

// The operations of an atomic word of a pointer, for a generic class such as Atomic<T, WordItems>.
export function pointerWord(lines: mut<string[]>): void {
    const lock = "global::System.Threading.Interlocked.";
    const order = "global::System.Threading.Volatile.";
    const word = "ref global::Tsonic.Runtime.Word<RawAddress<T>> word";
    lines.push("internal readonly struct PointerWord<T> : global::Tsonic.Runtime.AtomicWord<RawAddress<T>>");
    lines.push("{");
    lines.push("    public bool Releases => false;");
    lines.push("    public bool Called => false;");
    lines.push("    public void Enter(object caller) {}");
    lines.push(
        "    public global::Tsonic.Runtime.Word<RawAddress<T>> Copy(global::Tsonic.Runtime.Word<RawAddress<T>> value)",
    );
    lines.push('        => throw new global::System.InvalidOperationException("A copy of an atomic word");');
    lines.push("    public void Release(ref global::Tsonic.Runtime.Word<RawAddress<T>> value) {}");
    lines.push(`    public RawAddress<T> Read(${word}) => new(${order}Read(ref word.Value.Address));`);
    lines.push(`    public RawAddress<T> CompareRead(${word})`);
    lines.push(`        => new(${lock}CompareExchange(ref word.Value.Address, default, default));`);
    lines.push(
        `    public void Write(${word}, RawAddress<T> value) => ${order}Write(ref word.Value.Address, value.Address);`,
    );
    lines.push(`    public RawAddress<T> Exchange(${word}, RawAddress<T> value)`);
    lines.push(`        => new(${lock}Exchange(ref word.Value.Address, value.Address));`);
    lines.push(`    public RawAddress<T> CompareExchange(${word}, RawAddress<T> expected, RawAddress<T> value)`);
    lines.push(`        => new(${lock}CompareExchange(ref word.Value.Address, value.Address, expected.Address));`);
    lines.push(`    public RawAddress<T> FetchAdd(${word}, RawAddress<T> increment)`);
    lines.push('        => throw new global::System.InvalidOperationException("An addition without an integer");');
    lines.push("}");
}

export function printPointer(lines: mut<string[]>, row: Adapter): void {
    if (row.operation === "Pin") {
        const keep = row.pointerOrigin === "Range" ? "RawStorage.Keep(a0.Range())" : "a0.Range().Pin";
        lines.push(`        return new(0, ${keep});`);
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

function genericBridge(row: Adapter): string {
    const allocate = row.operation === "Allocate";
    const output = allocate
        ? "nint"
        : row.operation === "Free"
          ? "void"
          : row.operation === "Edit"
            ? "global::System.Span<T>"
            : "global::System.ReadOnlySpan<T>";
    const parameters = allocate ? "uint a0" : "nint a0, uint a1";
    const args = allocate ? "a0" : "(T*)a0, a1";
    const cast = allocate ? "(nint)" : "";
    return `    public static ${output} Call${row.id}<T>(${parameters}) where T : unmanaged => ${cast}${row.name}<T>(${args});`;
}

function rawBridge(row: Adapter): string {
    if (row.values.len() !== 0) {
        return genericBridge(row);
    }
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

function printRange(lines: mut<string[]>, row: Adapter, parameters: string): void {
    const element = row.result.scalar.keyword;
    const wrapper = typeName(row.result.type);
    const span = row.operation === "Edit" ? "Span" : "ReadOnlySpan";
    const output = row.retainedRange ? wrapper : `global::System.${span}<${element}>`;
    lines.push(`    internal static ${output} N${row.id}(${parameters})`);
    lines.push("    {");
    if (!row.pointerOrigin.isEmpty()) {
        lines.push("        if (a0.Source is { } origin)");
        lines.push("        {");
        if (row.retainedRange) {
            lines.push(
                `            return ${wrapper}.Restore(RawStorage.Managed<${element}>(origin, a0.Address, a1));`,
            );
        } else {
            lines.push(`            return RawStorage.Project<${element}>(origin, a0.Address, a1);`);
        }
        lines.push("        }");
    }
    const call = `RawStorage.Call${row.id}<${element}>(a0.Address, a1)`;
    if (row.retainedRange) {
        lines.push(`        int length = ${call}.Length;`);
        lines.push(`        return ${wrapper}.Restore(RawStorage.Heap<${element}>(a0.Address, length));`);
    } else {
        lines.push(`        return ${call};`);
    }
    lines.push("    }");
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
        } else if (row.pointerOrigin.isEmpty() || row.values.len() !== 0) {
            inputs.push(operand + "Address");
        } else {
            pin(pins, operand, i);
            inputs.push(location(operand, i));
        }
    }
    if (row.operation === "View" || row.operation === "Edit") {
        return printRange(lines, row, parameters.join(", "));
    }
    const output = typeName(row.result.type);
    lines.push(`    internal static ${output} N${row.id}(${parameters.join(", ")})`);
    lines.push("    {");
    for (const line of pins) {
        lines.push(line);
    }
    const arg = row.values.len() === 0 ? "" : `<${row.result.scalar.keyword}>`;
    const call = `RawStorage.Call${row.id}${arg}(${inputs.join(", ")})`;
    const expression = row.result.conversion === "Pointer" ? `new(${call})` : call;
    lines.push("        " + (output === "void" ? "" : "return ") + expression + ";");
    lines.push("    }");
}
