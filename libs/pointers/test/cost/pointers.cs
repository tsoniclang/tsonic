using System;
using System.Diagnostics;
using System.Runtime.InteropServices;

static unsafe class PointersHand
{
    struct Values
    {
        uint* data;
        int count, capacity;

        public void Add(uint* arena, uint value)
        {
            if (count == capacity)
            {
                capacity = count == 0 ? 1 : count * 2;
                if (capacity > 4095 - *arena) throw new InvalidOperationException();
                var next = arena + *arena;
                *arena += (uint)capacity;
                new ReadOnlySpan<uint>(data, count).CopyTo(new Span<uint>(next, capacity));
                data = next;
            }
            data[count++] = value;
        }

        public uint Sum()
        {
            uint total = 0;
            for (int i = 0; i < count; ++i) total += data[i];
            return total;
        }
    }

    static uint Batch(uint seed)
    {
        var arena = (uint*)NativeMemory.Alloc(4095, sizeof(uint));
        try
        {
            *arena = 1;
            Values left = default, right = default;
            for (uint i = 0; i < 1024; i++)
            {
                left.Add(arena, seed + i);
                right.Add(arena, seed + 1024 - i);
            }
            return left.Sum() + right.Sum() + *arena;
        }
        finally { NativeMemory.Free(arena); }
    }

    internal static (long, long) Bench(string name)
    {
        if (name != "arena") throw new ArgumentException(name);
        uint total = 0;
        long start = Stopwatch.GetTimestamp();
        for (uint seed = 0; seed < 256; seed++) total += Batch(seed);
        return ((long)Stopwatch.GetElapsedTime(start).TotalNanoseconds, total);
    }
}
