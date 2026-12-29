using tsonic.simd;
using System;
using System.Diagnostics;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using Buffer = (nint Address, uint Count);

static class Probe
{
    [InlineArray(5)] struct Five<T> where T : unmanaged { T first; }
    [InlineArray(2)] struct Two<T> where T : unmanaged { T first; }
    struct Empty { }
    record struct Brain(ushort Bits);

    static void Check<S,T>(S actual, params T[] expected) where S : unmanaged where T : unmanaged
    {
        unsafe { if (sizeof(S) != expected.Length * sizeof(T)) throw new Exception("Wrong width"); }
        unsafe
        {
            for (int i = 0; i < expected.Length; i++)
                if (!expected[i].Equals(((T*)&actual)[i])) throw new Exception($"Wrong element {i}");
        }
    }

    unsafe static S Read<S>(void* source) where S : unmanaged => Unsafe.ReadUnaligned<S>(source);

    static void Arithmetic()
    {
        unsafe
        {
            float* input = stackalloc float[] { 1e20f, 1, -1e20f, 1, 2 };
            var a = new vector.Packed<float, Five<float>>(Read<Five<float>>(input), 10, 5);
            if (a.ordered(5) != 3) throw new Exception("Order");
            new Span<float>(input, 5).Fill(2);
            var b = new vector.Packed<float, Five<float>>(Read<Five<float>>(input), 10, 5);
            Check(b.multiplyAdd<Five<float>>(b, b, 5), 6f, 6f, 6f, 6f, 6f);
            Check(b.minus<Five<float>>(b, 5), 0f, 0f, 0f, 0f, 0f);
            Check(b.times<Five<float>>(b, 5), 4f, 4f, 4f, 4f, 4f);
            Check<Five<byte>,byte>(a.less<Five<byte>>(b, 5), 0, 1, 1, 1, 0);
            Check<Five<byte>,byte>(a.equal<Five<byte>>(b, 5), 0, 0, 0, 0, 1);
            byte* mask = stackalloc byte[] { 0, 255, 0, 3, 0 };
            Check(a.choose<Five<byte>,Five<float>>(Read<Five<byte>>(mask), b, 5), 2f, 1f, 2f, 1f, 2f);
        }
        var empty = new vector.Packed<byte, Empty>(new Empty(), 4, 0);
        if (empty.ordered(0) != 0) throw new Exception("Empty");
    }

    static void Small()
    {
        unsafe
        {
            byte* input = stackalloc byte[] { 255, 2 };
            var bytes = new vector.Packed<byte, Two<byte>>(Read<Two<byte>>(input), 4, 2);
            if (bytes.ordered(2) != 1) throw new Exception("Wrap");
        }
        unsafe
        {
            Half* h = stackalloc Half[] { (Half)1, (Half)2 };
            var half = new vector.Packed<Half, Two<Half>>(Read<Two<Half>>(h), 8, 2);
            if (half.ordered(2) != (Half)3) throw new Exception("Half");
            Check(half.plus<Two<Half>>(half, 2), (Half)2, (Half)4);
        }
        unsafe
        {
            Brain* raw = stackalloc Brain[] { new(0x7fc0), new(0x8000) };
            var brain = new vector.Packed<Brain, Two<Brain>>(Read<Two<Brain>>(raw), 9, 2);
            Check<Two<byte>,byte>(brain.equal<Two<byte>>(brain, 2), 0, 1);
        }
        if (vector.typedLane(3, 0) != 3) throw new Exception("Lane conversion");
    }

    static void Access()
    {
        unsafe
        {
            int* data = stackalloc int[] { 1, 2, 3, 4 };
            uint* indices = stackalloc uint[] { 3, 0, 3, 1, 2 };
            Buffer source = ((nint)data, 4);
            var positions = Read<Five<uint>>(indices);
            if (!vector.within(positions, 4, 5) || vector.within(positions, 3, 5) ||
                !vector.within(new Empty(), 0, 0)) throw new Exception("Bounds");
            Check(vector.gathered<int,Five<uint>,Five<int>>(source, positions, 2, 5), 4, 1, 4, 2, 3);
            Check(vector.loaded<int,Two<int>>(source, 1, 2, 2, 2), 2, 3);
            byte* bits = stackalloc byte[] { 0, 0 };
            Check(vector.masked<int,Two<byte>,Two<int>,Two<int>>((0, 0), uint.MaxValue, Read<Two<byte>>(bits), Read<Two<int>>(data), 2), 1, 2);
            bits[0] = 255;
            Check(vector.masked<int,Two<byte>,Two<int>,Two<int>>(source, 3, Read<Two<byte>>(bits), Read<Two<int>>(data), 2), 4, 2);
            var x = Read<Four<int>>(data);
            Check(vector.reordered<int,Four<int>,Five<uint>,Five<int>>(x, positions, 5), 4, 1, 4, 2, 3);
            Check(whole.intersection<int,Four<int>,Four<int>,Four<int>>(x, x, 4), 1, 2, 3, 4);
            Check(whole.leftShift<int,Four<int>,Four<int>>(x, 1, 4), 2, 4, 6, 8);
            data[0] = int.MaxValue;
            data[3] = int.MinValue;
            x = Read<Four<int>>(data);
            Check(whole.limitedSum<int,Four<int>,Four<int>,Four<int>>(x, x, 2, 4), int.MaxValue, 4, 6, int.MinValue);
            Check(whole.limitedSum<int,int,int,int>(*data, *data, 2, 1), int.MaxValue);
        }
    }

    const uint expected = 65536;
    static vector.Packed<float, nint> wide;
    unsafe static float* input;
    static uint Provider() => (uint)wide.ordered(expected);

    static uint Direct()
    {
        float total = 0;
        unsafe { for (uint i = 0; i < expected; ++i) total += input[i]; }
        return (uint)total;
    }

    static void Main()
    {
        Arithmetic();
        Small();
        Access();
        Speed<float,Four<float>,Four<byte>>.Run();
        Speed<float,Eight<float>,Eight<byte>>.Run();
        Speed<float,Sixteen<float>,Sixteen<byte>>.Run();
        Speed<double,Four<double>,Four<byte>>.Run();
        unsafe { input = (float*)NativeMemory.Alloc(expected, sizeof(float)); }
        try
        {
            unsafe { new Span<float>(input, (int)expected).Fill(1); }
            unsafe
            {
                var first = new vector.Packed<float, nint>(((nint)input, expected), 10, expected);
                wide = first.Copy();
                first.End();
            }
            var sum = wide.plus<Buffer>(wide, expected);
            try
            {
                unsafe { if (((float*)sum.Address)[expected - 1] != 2) throw new Exception("Wide addition"); }
            }
            finally { unsafe { NativeMemory.Free((void*)sum.Address); } }
            Measure(100);
        }
        finally
        {
            wide.End();
            unsafe { NativeMemory.Free(input); }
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
