using System;
using System.Threading;
using System.Runtime.CompilerServices;

namespace Tsonic.Generated;

internal struct TextBlock
{
    private long references;
    internal uint Capacity;
    // The text owner keeps the UTF-16 range live for this operation.
    internal unsafe char* Data;

    // The text owner keeps the UTF-16 range live for this operation.
    internal unsafe static TextBlock* Create(uint capacity, bool literal)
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
    // The text owner keeps the UTF-16 range live for this operation.
    internal unsafe static TextBlock* Resize(TextBlock* block, uint capacity)
    {
        nuint bytes = (nuint)sizeof(TextBlock) + (nuint)capacity * sizeof(char);
        block = (TextBlock*)Allocation.Grow((byte*)block, bytes);
        block->Capacity = capacity;
        block->Data = (char*)(block + 1);
        return block;
    }

    // A null block is empty and an immortal literal has a negative count.
    [MethodImpl(MethodImplOptions.AggressiveInlining)]
    // The text owner keeps the UTF-16 range live for this operation.
    internal unsafe static bool Counted(TextBlock* block) => block != null && Volatile.Read(ref block->references) >= 0;

    [MethodImpl(MethodImplOptions.AggressiveInlining)]
    // The text owner keeps the UTF-16 range live for this operation.
    internal unsafe static void Keep(TextBlock* block)
    {
        if (Counted(block)) Increment(block);
    }

    [MethodImpl(MethodImplOptions.NoInlining)]
    // The text owner keeps the UTF-16 range live for this operation.
    private unsafe static void Increment(TextBlock* block)
    {
        if (Interlocked.Increment(ref block->references) < 0) Environment.FailFast("Tsonic storage exhausted");
    }

    // The text owner keeps the UTF-16 range live for this operation.
    internal unsafe static bool Unique(TextBlock* block) => block != null && Volatile.Read(ref block->references) == 1;

    [MethodImpl(MethodImplOptions.AggressiveInlining)]
    // The text owner keeps the UTF-16 range live for this operation.
    internal unsafe static void Release(TextBlock* block)
    {
        if (Counted(block)) Decrement(block);
    }

    [MethodImpl(MethodImplOptions.NoInlining)]
    // The text owner keeps the UTF-16 range live for this operation.
    private unsafe static void Decrement(TextBlock* block)
    {
        if (Interlocked.Decrement(ref block->references) == 0) Allocation.Free(block);
    }
}
