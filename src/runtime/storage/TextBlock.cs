using System;
using System.Threading;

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

    internal static TextBlock* Resize(TextBlock* block, uint capacity)
    {
        nuint bytes = (nuint)sizeof(TextBlock) + (nuint)capacity * sizeof(char);
        try { block = (TextBlock*)System.Runtime.InteropServices.NativeMemory.Realloc(block, bytes); }
        catch (OutOfMemoryException error) { Environment.FailFast("Tsonic storage exhausted", error); throw; }
        block->Capacity = capacity;
        block->Data = (char*)(block + 1);
        return block;
    }

    internal static void Keep(TextBlock* block)
    {
        if (block == null || Volatile.Read(ref block->references) < 0) return;
        if (Interlocked.Increment(ref block->references) < 0) Environment.FailFast("Tsonic storage exhausted");
    }

    internal static bool Unique(TextBlock* block) => block != null && Volatile.Read(ref block->references) == 1;

    internal static void Release(TextBlock* block)
    {
        if (block == null || Volatile.Read(ref block->references) < 0) return;
        if (Interlocked.Decrement(ref block->references) != 0) return;
        Allocation.Free(block);
    }
}
