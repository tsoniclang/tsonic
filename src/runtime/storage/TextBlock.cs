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
        TextBlock* block = (TextBlock*)Allocation.Create<byte>(bytes);
        block->Data = (char*)(block + 1);
        block->Capacity = capacity;
        block->references = literal ? -1 : 1;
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
