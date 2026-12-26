using System;
using System.Threading;
using System.Runtime.CompilerServices;

namespace Tsonic.Generated;

internal unsafe struct TextBlock
{
    private long references;
    internal uint Capacity;
    internal char* Data;

    internal static TextBlock* Create(uint capacity, bool literal)
    {
        // Header and UTF-16 units share a lifetime and one allocation.
        nuint bytes = (nuint)sizeof(TextBlock) + (nuint)capacity * sizeof(char);
        // The header is assigned below. Writers fill the visible range before
        // returning a Text. Spare capacity is never part of that range.
        TextBlock* block = (TextBlock*)Allocation.Create<byte>(bytes, clear: false);
        block->Data = (char*)(block + 1);
        block->Capacity = capacity;
        block->references = literal ? -1 : 1;
        return block;
    }

    // Reserve consumes a unique, unsliced prefix. No outstanding loan or
    // suffix aliases it. Realloc invalidates the old header and interior
    // pointers, so rebuild Data and return the sole usable block address.
    internal static TextBlock* Resize(TextBlock* block, uint capacity)
    {
        nuint bytes = (nuint)sizeof(TextBlock) + (nuint)capacity * sizeof(char);
        try { block = (TextBlock*)System.Runtime.InteropServices.NativeMemory.Realloc(block, bytes); }
        catch (OutOfMemoryException error) { Environment.FailFast("Tsonic storage exhausted", error); throw; }
        block->Capacity = capacity;
        block->Data = (char*)(block + 1);
        return block;
    }

    // A null block is empty and an immortal literal has a negative count.
    [MethodImpl(MethodImplOptions.AggressiveInlining)]
    internal static bool Counted(TextBlock* block) => block != null && Volatile.Read(ref block->references) >= 0;

    [MethodImpl(MethodImplOptions.AggressiveInlining)]
    internal static void Keep(TextBlock* block)
    {
        if (Counted(block)) Increment(block);
    }

    [MethodImpl(MethodImplOptions.NoInlining)]
    private static void Increment(TextBlock* block)
    {
        if (Interlocked.Increment(ref block->references) < 0) Environment.FailFast("Tsonic storage exhausted");
    }

    internal static bool Unique(TextBlock* block) => block != null && Volatile.Read(ref block->references) == 1;

    [MethodImpl(MethodImplOptions.AggressiveInlining)]
    internal static void Release(TextBlock* block)
    {
        if (Counted(block)) Decrement(block);
    }

    [MethodImpl(MethodImplOptions.NoInlining)]
    private static void Decrement(TextBlock* block)
    {
        if (Interlocked.Decrement(ref block->references) == 0) Allocation.Free(block);
    }
}
