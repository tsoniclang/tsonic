using tsonic.simd;
using System;
using System.Diagnostics;
using System.Numerics;
using System.Runtime.CompilerServices;
using System.Runtime.Intrinsics;
using Buffer = (nint Address, uint Count);

[InlineArray(4)] struct Four<T> where T : unmanaged { T first; }
[InlineArray(8)] struct Eight<T> where T : unmanaged { T first; }
[InlineArray(16)] struct Sixteen<T> where T : unmanaged { T first; }

static class Speed<T,S,M> where T : unmanaged, INumber<T> where S : unmanaged where M : unmanaged
{
    const int Length = 4096;
    const int Repeats = 512;
    unsafe static uint Width => (uint)sizeof(M);
    unsafe static T* x;
    unsafe static T* y;
    unsafe static T* z;
    unsafe static T* output;

    [MethodImpl(MethodImplOptions.AggressiveInlining)]
    unsafe static vector.Packed<T,S> Load(T* address, uint i) =>
        new(vector.loaded<T,S>(((nint)address, Length), i, Width, 0, Width), 0, Width);

    [MethodImpl(MethodImplOptions.AggressiveInlining)]
    unsafe static void Store(S result, uint i) =>
        new vector.Packed<T,S>(result, 0, Width).store(((nint)output, Length), i, Width);

    [MethodImpl(MethodImplOptions.NoInlining)]
    static void Multiply()
    {
        unsafe
        {
            for (uint i = 0; i < Length; i += Width)
                Store(Load(x,i).multiplyAdd<S>(Load(y,i), Load(z,i), Width), i);
        }
    }

    [MethodImpl(MethodImplOptions.NoInlining)]
    static void Choose()
    {
        for (uint i = 0; i < Length; i += Width)
        {
            unsafe
            {
                var left = Load(x,i);
                var right = Load(y,i);
                var mask = new vector.Packed<byte,M>(left.less<M>(right, Width), 0, Width);
                Store(left.choose<M,S>(mask.lanes<M>(Width), right, Width), i);
            }
        }
    }

    [MethodImpl(MethodImplOptions.NoInlining)]
    static void Copy()
    {
        unsafe
        {
            for (uint i = 0; i < Length; i += Width)
                Load(x,i).store(((nint)output, Length), i, Width);
        }
    }

    static void DirectMultiply()
    {
        unsafe
        {
            for (int i = 0; i < Length; i += Vector128<T>.Count)
                (Vector128.Load(x+i) * Vector128.Load(y+i) + Vector128.Load(z+i)).Store(output+i);
        }
    }

    static void DirectChoose()
    {
        for (int i = 0; i < Length; i += Vector128<T>.Count)
        {
            unsafe
            {
                var a = Vector128.Load(x+i);
                var b = Vector128.Load(y+i);
                Vector128.ConditionalSelect(Vector128.LessThan(a,b), a, b).Store(output+i);
            }
        }
    }

    static void DirectCopy()
    {
        unsafe
        {
            for (int i = 0; i < Length; i += Vector128<T>.Count)
                Vector128.Load(x+i).Store(output+i);
        }
    }

    static long Time(Action operation)
    {
        long gc = GC.GetAllocatedBytesForCurrentThread(), native = vector.Allocations;
        long start = Stopwatch.GetTimestamp();
        for (int i = 0; i < Repeats; ++i) operation();
        long elapsed = Stopwatch.GetTimestamp() - start;
        if (gc != GC.GetAllocatedBytesForCurrentThread() || native != vector.Allocations)
            throw new Exception("Allocation inside the timed loop");
        return elapsed;
    }

    static void Measure(string name, Action provider, Action direct)
    {
        direct();
        unsafe
        {
            var expected = new ReadOnlySpan<T>(output, Length).ToArray();
            new Span<T>(output, Length).Clear();
            provider();
            if (!new ReadOnlySpan<T>(output, Length).SequenceEqual(expected)) throw new Exception(name);
        }
        long a = long.MaxValue, b = long.MaxValue;
        for (int i = 0; i < 15; ++i)
        {
            long first = Time(i % 2 == 0 ? provider : direct);
            long second = Time(i % 2 == 0 ? direct : provider);
            a = Math.Min(a, i % 2 == 0 ? first : second);
            b = Math.Min(b, i % 2 == 0 ? second : first);
        }
        Console.WriteLine($"{typeof(T).Name} x{Width} {name} {a} {b} ratio {(double)a/b:F3}");
    }

    internal static void Run()
    {
        unsafe
        {
            fixed (T* data = new T[Length * 4])
            {
                x = data;
                y = data + Length;
                z = data + Length * 2;
                output = data + Length * 3;
                var random = new Random(153);
                for (int i = 0; i < Length; i++)
                {
                    x[i] = T.CreateChecked(random.NextDouble());
                    y[i] = T.CreateChecked(random.NextDouble());
                    z[i] = T.CreateChecked(random.NextDouble());
                }
                Measure("multiplyAdd", Multiply, DirectMultiply);
                Measure("less+choose", Choose, DirectChoose);
                Measure("load+store", Copy, DirectCopy);
            }
        }
    }
}
