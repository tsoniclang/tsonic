using System;
using System.Diagnostics;
using System.Runtime.CompilerServices;

static class MemoryHand
{
    [SkipLocalsInit]
    static uint Bytes(int seed, bool fixedSize)
    {
        Span<byte> values = fixedSize ? stackalloc byte[4096] : GC.AllocateUninitializedArray<byte>(4096);
        for (int i = 0; i < values.Length; i++) values[i] = unchecked((byte)(i + seed));
        uint sum = 0;
        foreach (var value in values) sum += value;
        return sum;
    }

    internal static (long, long) Bench(string name)
    {
        uint total = 0;
        long start = Stopwatch.GetTimestamp();
        if (name is "fixed" or "unfilled")
            for (int seed = 0; seed < 512; seed++) total += Bytes(seed, name == "fixed");
        else if (name is "words" or "zeroed")
            for (int seed = 0; seed < 256; seed++)
            {
                var values = name == "zeroed" ? new uint[4096] : GC.AllocateUninitializedArray<uint>(4096);
                for (int i = 0; i < values.Length; i++) values[i] = (uint)(i + seed);
                foreach (var value in values) total += value;
            }
        else throw new ArgumentException(name);
        return ((long)Stopwatch.GetElapsedTime(start).TotalNanoseconds, total);
    }
}
