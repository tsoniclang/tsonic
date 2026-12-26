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
        TextBlock* block = Allocation.Create<TextBlock>(1);
        block->Data = Allocation.Create<char>(capacity);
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
        Allocation.Free(block->Data);
        Allocation.Free(block);
    }
}
