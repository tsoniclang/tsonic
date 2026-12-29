using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using static tsonic.pointers.index;

static class Probe
{
    static int claims;

    static nint Copy(nint item)
    {
        if (item != 0) claims++;
        return item;
    }

    static void End(ref nint item)
    {
        if (item != 0) claims--;
        item = 0;
    }

    static void Descriptors()
    {
        Pointer<nint> first, next;
        // Both callbacks are static and live until both blocks have been freed.
        unsafe
        {
            first = heapAllocate<nint>(3, &Copy, &End);
            next = heapAllocate<nint>(6, &Copy, &End);
        }
        first.write(7);
        first.offset(1).write(8);
        first.offset(2).write(9);
        nint saved = first.read();
        first.write(saved);
        End(ref saved);
        if (claims != 3) throw new Exception("Replacement");
        copyPrefix(next, first, 2);
        freeBlock(first, 3);
        if (claims != 2) throw new Exception("Prefix transfer");
        saved = next.offset(1).read();
        if (saved != 8 || claims != 3) throw new Exception("Read");
        End(ref saved);
        freeBlock(next, 6);
        if (claims != 0) throw new Exception("Release");
    }

    static void Addresses()
    {
        var empty = heapAllocate<byte>(0);
        if (view(empty, 0) != (0, 0) || edit(empty, 0, 0) != (0, 0)) throw new Exception();
        freeBlock(empty, 0);
        unsafe
        {
            int* items = stackalloc int[] { 1, 2, 3 };
            var suffix = pointer<int>(((nint)(items + 1), 2));
            var last = suffix.offset(1);
            last.write(42);
            if (last.offset(-1).read() != 2 || items[2] != 42) throw new Exception();
            var (address, length) = edit(suffix, 1, 1);
            if (length != 1 || *(int*)address != 42) throw new Exception();
        }
        var aligned = heapAllocate<Int128>(2);
        if ((view(aligned, 0).Item1 & 15) != 0) throw new Exception("Alignment");
        freeBlock(aligned, 2);
    }

    const uint expected = 65536;
    static Pointer<uint> source, target;
    unsafe static uint* input;
    unsafe static uint* output;

    static uint Provider()
    {
        copyPrefix(target, source, expected);
        return target.offset(expected - 1).read();
    }

    static uint Direct()
    {
        unsafe
        {
            NativeMemory.Copy(input, output, expected * sizeof(uint));
            return output[expected - 1];
        }
    }

    static void Main()
    {
        Addresses();
        Descriptors();
        source = heapAllocate<uint>(expected);
        target = heapAllocate<uint>(expected);
        try
        {
            for (uint i = 0; i < expected; ++i) source.offset(i).write(i + 1);
            unsafe { input = (uint*)view(source, expected).Item1; }
            if (Provider() != expected) throw new Exception("Copy");
            unsafe { output = (uint*)edit(target, 0, expected).Item1; }
            for (uint i = 0; i < expected; ++i)
                if (target.offset(i).read() != i + 1) throw new Exception("Contents");
            Measure(500);
        }
        finally
        {
            freeBlock(target, expected);
            freeBlock(source, expected);
        }
    }

    static long Time(Func<uint> operation, int repeats)
    {
        uint total = 0;
        long start = Stopwatch.GetTimestamp();
        for (int i = 0; i < repeats; ++i) total += operation();
        long ticks = Stopwatch.GetTimestamp() - start;
        if (total != expected * (uint)repeats) throw new Exception("Wrong result");
        return ticks;
    }

    static void Measure(int repeats)
    {
        long a = long.MaxValue, b = long.MaxValue;
        Time(Provider, repeats);
        Time(Direct, repeats);
        Console.WriteLine($"Repeats {repeats}");
        for (int i = 0; i < 15; ++i)
        {
            long first = Time(i % 2 == 0 ? Provider : Direct, repeats);
            long second = Time(i % 2 == 0 ? Direct : Provider, repeats);
            var (x, y) = i % 2 == 0 ? (first, second) : (second, first);
            Console.WriteLine($"{x} {y}");
            a = Math.Min(a, x);
            b = Math.Min(b, y);
        }
        Console.WriteLine($"Ratio {(double)a / b:F3}");
    }
}
