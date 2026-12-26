namespace tsonic.simd;

using System;
using System.Numerics;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Runtime.Intrinsics;
using System.Threading;
using Buffer = (nint Address, uint Count);

// All owning buffers transfer to the caller. Inputs are valid only during
// this call. The shared library supplies checked offsets or an unsafe site.
public static class vector
{
#if PROBE
    internal static long Allocations;
#endif
    internal unsafe static T* Reserve<T>(uint count) where T : unmanaged
    {
        if (count == 0) return null;
#if PROBE
        Allocations++;
#endif
        nuint width = (nuint)sizeof(T);
        try
        {
            void* data = NativeMemory.Alloc(count, width);
            if (data == null) Environment.FailFast("Tsonic storage exhausted");
            return (T*)data;
        }
        catch (OutOfMemoryException error)
        {
            Environment.FailFast("Tsonic storage exhausted", error);
            throw;
        }
    }

    public static U typedLane<T,U>(T value, U destination) where T : unmanaged where U : unmanaged
    {
        if (typeof(T) != typeof(U)) throw new InvalidOperationException("Expected the converted type");
        return Unsafe.BitCast<T,U>(value);
    }

    // All pointers to inline storage refer to by-value arguments or local results.
    internal unsafe static T* Data<T,S>(S* value) where T : unmanaged where S : unmanaged =>
        typeof(S) == typeof(Buffer) ? (T*)((Buffer*)value)->Address : (T*)value;

    internal unsafe static T* Output<T,R>(R* value, uint count) where T : unmanaged where R : unmanaged
    {
        if (typeof(R) != typeof(Buffer)) return (T*)value;
        T* address = Reserve<T>(count);
        *(Buffer*)value = ((nint)address, count);
        return address;
    }

    [MethodImpl(MethodImplOptions.AggressiveInlining)]
    public static R loaded<T,R>(Buffer values, uint start, uint count, byte kind, uint extent)
        where T : unmanaged where R : unmanaged
    {
        if (extent != count) throw new InvalidOperationException("Inconsistent lane count");
        if (count == 0) return default;
        unsafe
        {
            T* source = (T*)values.Address + start;
            if (typeof(R) != typeof(Buffer)) return Unsafe.ReadUnaligned<R>(source);
            R value = default;
            NativeMemory.Copy(source, Output<T,R>(&value, count), (nuint)count * (nuint)sizeof(T));
            return value;
        }
    }

    public static R gathered<T,P,R>(Buffer source, P indices, byte kind, uint extent)
        where T : unmanaged where P : unmanaged where R : unmanaged =>
        reordered<T,Buffer,P,R>(source, indices, extent);

    public static R reordered<T,V,P,R>(V values, P positions, uint extent)
        where T : unmanaged where V : unmanaged where P : unmanaged where R : unmanaged
    {
        R value = default;
        unsafe
        {
            var result = Output<T,R>(&value, extent);
            var source = Data<T,V>(&values);
            var indices = Data<uint,P>(&positions);
            for (uint i = 0; i < extent; ++i) result[i] = source[indices[i]];
        }
        return value;
    }

    public static bool within<P>(P positions, uint count, uint extent) where P : unmanaged
    {
        unsafe
        {
            var data = Data<uint,P>(&positions);
            uint i = 0;
            if (Vector128.IsHardwareAccelerated)
            {
                var limit = Vector128.Create(count);
                for (; extent - i >= 4; i += 4)
                    if (!Vector128.LessThanAll(Vector128.Load(data + i), limit)) return false;
            }
            for (; i < extent; ++i)
                if (data[i] >= count) return false;
        }
        return true;
    }

    public static R masked<T,M,F,R>(Buffer source, uint start, M bits, F fallback, uint extent)
        where T : unmanaged where M : unmanaged where F : unmanaged where R : unmanaged
    {
        R value = default;
        unsafe
        {
            var result = Output<T,R>(&value, extent);
            var mask = Data<byte,M>(&bits);
            var other = Data<T,F>(&fallback);
            for (uint i = 0; i < extent; ++i)
                result[i] = mask[i] == 0 ? other[i] : ((T*)source.Address)[start + i];
        }
        return value;
    }

    // Storage has the exact closed inline layout chosen by the target.
    // The logical length is a constant argument, independent of CPU width.
    public struct Packed<T,Storage> where T : unmanaged where Storage : unmanaged
    {
        private Storage data;

        private static bool Wide { [MethodImpl(MethodImplOptions.AggressiveInlining)] get => typeof(Storage) == typeof(nint); }

        // The external representation is immutable. A copy adds one claim.
        // Range access begins after the private counter, at scalar alignment.
        private static ref T First(ref Storage value)
        {
            unsafe { if (Wide) return ref *(T*)(Unsafe.As<Storage,nint>(ref value) + sizeof(long)); }
            return ref Unsafe.As<Storage,T>(ref value);
        }
        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        public Packed(Storage values, byte kind, uint count) => data = values;

        public Packed(Buffer values, byte kind, uint count)
        {
            if (!Wide || values.Count != count) throw new InvalidOperationException("Mismatched fixed storage");
            data = default;
            unsafe
            {
                var size = (nuint)count * (nuint)sizeof(T);
                try
                {
    #if PROBE
                    Allocations++;
    #endif
                    var pointer = (long*)NativeMemory.Alloc(size + sizeof(long));
                    if (pointer == null) Environment.FailFast("Tsonic storage exhausted");
                    *pointer = 1;
                    NativeMemory.Copy((void*)values.Address, pointer + 1, size);
                    Unsafe.As<Storage,nint>(ref data) = (nint)pointer;
                }
                catch (OutOfMemoryException error)
                {
                    Environment.FailFast("Tsonic storage exhausted", error);
                    throw;
                }
            }
        }

        public readonly Packed<T,Storage> Copy()
        {
            if (Wide)
            {
                unsafe
                {
                    var pointer = (long*)Unsafe.As<Storage,nint>(ref Unsafe.AsRef(in data));
                    if (pointer != null && Interlocked.Increment(ref *pointer) <= 1)
                        Environment.FailFast("Tsonic storage exhausted");
                }
            }
            return this;
        }

        public Packed<T,Storage> Take() { var old = this; this = default; return old; }
        public void Set(Packed<T,Storage> next) { End(); this = next; }
        public void End()
        {
            if (!Wide) return;
            unsafe
            {
                var pointer = (long*)Unsafe.As<Storage,nint>(ref data);
                data = default;
                if (pointer != null && Interlocked.Decrement(ref *pointer) == 0) NativeMemory.Free(pointer);
            }
        }

        public readonly T lane(uint index, uint count) => Unsafe.Add(ref First(ref Unsafe.AsRef(in data)), (nint)index);

        // A left fold preserves rounding and narrow wrapping at every step.
        private T Sum<U>(uint count) where U : unmanaged, INumber<U>
        {
            ref U first = ref Unsafe.As<T,U>(ref First(ref data));
            U total = default;
            for (uint i = 0; i < count; i++)
                total = unchecked(total + Unsafe.Add(ref first, (nint)i));
            return Unsafe.BitCast<U,T>(total);
        }

        public T ordered(uint count)
        {
            if (count == 0) return default;
            if (typeof(T) == typeof(float)) return Sum<float>(count);
            if (typeof(T) == typeof(double)) return Sum<double>(count);
            if (typeof(T) == typeof(Half)) return Sum<Half>(count);
            if (typeof(T) == typeof(int)) return Sum<int>(count);
            if (typeof(T) == typeof(uint)) return Sum<uint>(count);
            if (typeof(T) == typeof(byte)) return Sum<byte>(count);
            if (typeof(T) == typeof(sbyte)) return Sum<sbyte>(count);
            if (typeof(T) == typeof(short)) return Sum<short>(count);
            if (typeof(T) == typeof(ushort)) return Sum<ushort>(count);
            if (typeof(T) == typeof(long)) return Sum<long>(count);
            if (typeof(T) == typeof(ulong)) return Sum<ulong>(count);
            throw new InvalidOperationException("Bfloat16 addition is in the shared source");
        }
        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        public R lanes<R>(uint count) where R : unmanaged
        {
            if (!Wide) return Unsafe.As<Storage,R>(ref data);
            R value = default;
            unsafe { store(((nint)Output<T,R>(&value, count), count), 0, count); }
            return value;
        }
        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        public void store(Buffer values, uint start, uint count)
        {
            if (count == 0) return;
            unsafe
            {
                var destination = (T*)values.Address + start;
                if (Wide) NativeMemory.Copy(Unsafe.AsPointer(ref First(ref data)), destination, (nuint)count * (nuint)sizeof(T));
                else Unsafe.WriteUnaligned(destination, data);
            }
        }
        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        private readonly U Read<U>() where U : unmanaged =>
            Unsafe.ReadUnaligned<U>(ref Unsafe.As<Storage,byte>(ref Unsafe.AsRef(in data)));

        // Each public mask byte is zero or one. A caller can supply any nonzero
        // byte to choose. Expand the zero test to select the other operand.
        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        private static Vector128<byte> Inactive<M>(in M bits) where M : unmanaged
        {
            ref var source = ref Unsafe.As<M,byte>(ref Unsafe.AsRef(in bits));
            unsafe
            {
                var bytes = sizeof(M) == 4 ? Vector128.CreateScalar(Unsafe.ReadUnaligned<uint>(ref source)).AsByte()
                    : sizeof(M) == 8 ? Vector128.CreateScalar(Unsafe.ReadUnaligned<ulong>(ref source)).AsByte()
                    : Unsafe.ReadUnaligned<Vector128<byte>>(ref source);
                return Vector128.Equals(bytes, Vector128<byte>.Zero);
            }
        }
        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        private static Vector128<T> Expand(Vector128<byte> bits, byte first)
        {
            unsafe
            {
                var pattern = sizeof(T) == 8
                    ? Vector128.Create(0UL, 0x0101010101010101UL).AsByte()
                    : Vector128.Create(0U, 0x01010101U, 0x02020202U, 0x03030303U).AsByte();
                return Vector128.Shuffle(bits, pattern + Vector128.Create(first)).As<byte,T>();
            }
        }
        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        private static Vector256<T> ExpandPair(Vector128<byte> bits, byte first) =>
            Vector256.Create(Expand(bits, first), Expand(bits, (byte)(first + Vector128<T>.Count)));

        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        private R Select<M,R>(in M bits, in Packed<T,Storage> other) where M : unmanaged where R : unmanaged
        {
            var bytes = Inactive(bits);
            unsafe
            {
                if (sizeof(Storage) == 16)
                    return Unsafe.BitCast<Vector128<T>,R>(Vector128.ConditionalSelect(Expand(bytes, 0),
                        other.Read<Vector128<T>>(), Read<Vector128<T>>()));
            }
            unsafe
            {
                if (sizeof(Storage) == 32)
                    return Unsafe.BitCast<Vector256<T>,R>(Vector256.ConditionalSelect(ExpandPair(bytes, 0),
                        other.Read<Vector256<T>>(), Read<Vector256<T>>()));
            }
            var mask = Vector512.Create(ExpandPair(bytes, 0), ExpandPair(bytes, 8));
            return Unsafe.BitCast<Vector512<T>,R>(Vector512.ConditionalSelect(mask,
                other.Read<Vector512<T>>(), Read<Vector512<T>>()));
        }

        // Comparisons produce all bits set or clear. Signed packing preserves
        // both values, even when the only available instruction saturates.
        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        private static Vector128<short> Pack(Vector128<int> a, Vector128<int> b) =>
            System.Runtime.Intrinsics.X86.Sse2.IsSupported
                ? System.Runtime.Intrinsics.X86.Sse2.PackSignedSaturate(a, b) : Vector128.Narrow(a,b);

        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        private static Vector128<byte> Bytes(Vector128<short> a, Vector128<short> b)
        {
            var packed = System.Runtime.Intrinsics.X86.Sse2.IsSupported
                ? System.Runtime.Intrinsics.X86.Sse2.PackSignedSaturate(a,b) : Vector128.Narrow(a,b);
            return packed.AsByte() & Vector128<byte>.One;
        }

        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        private static Vector128<int> CompareBlock(Vector128<T> a, Vector128<T> b, bool equal) =>
            (equal ? Vector128.Equals(a,b) : Vector128.LessThan(a,b)).AsInt32();

        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        private static Vector128<short> ComparePair(Vector256<T> a, Vector256<T> b, bool equal)
        {
            var lo = CompareBlock(a.GetLower(), b.GetLower(), equal);
            var hi = CompareBlock(a.GetUpper(), b.GetUpper(), equal);
            unsafe { if (sizeof(T) == 8) return Pack(Vector128.Narrow(lo.AsInt64(),hi.AsInt64()), default); }
            return Pack(lo,hi);
        }

        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        private R Compact<R>(in Packed<T,Storage> b, bool equal) where R : unmanaged
        {
            Vector128<short> lo, hi = default;
            unsafe
            {
                if (sizeof(Storage) == 16)
                    lo = Pack(CompareBlock(Read<Vector128<T>>(),
                        b.Read<Vector128<T>>(),equal), default);
                else if (sizeof(Storage) == 32)
                    lo = ComparePair(Read<Vector256<T>>(),
                        b.Read<Vector256<T>>(),equal);
                else
                {
                    var x = Read<Vector512<T>>();
                    var y = b.Read<Vector512<T>>();
                    lo = ComparePair(x.GetLower(), y.GetLower(), equal);
                    hi = ComparePair(x.GetUpper(), y.GetUpper(), equal);
                }
            }
            var bytes = Bytes(lo,hi);
            unsafe { if (sizeof(R) == 4) return Unsafe.BitCast<uint,R>(bytes.AsUInt32().ToScalar()); }
            unsafe { if (sizeof(R) == 8) return Unsafe.BitCast<ulong,R>(bytes.AsUInt64().ToScalar()); }
            return Unsafe.BitCast<Vector128<byte>,R>(bytes);
        }

        private unsafe static bool BlockMask
        {
            [MethodImpl(MethodImplOptions.AggressiveInlining)]
            get => Vector128<T>.IsSupported && ((sizeof(T) == 4 && sizeof(Storage) is 16 or 32 or 64)
                || (sizeof(T) == 8 && sizeof(Storage) == 32));
        }

        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        public R choose<M,R>(M bits, in Packed<T,Storage> other, uint count) where M : unmanaged where R : unmanaged
        {
            if (BlockMask) return Select<M,R>(bits,other);
            R value = default;
            unsafe
            {
                var result = Output<T,R>(&value, count);
                for (uint i = 0; i < count; ++i)
                    result[i] = Data<byte,M>(&bits)[i] != 0 ? lane(i,count) : other.lane(i,count);
            }
            return value;
        }

        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        public R plus<R>(in Packed<T,Storage> b, uint count) where R : unmanaged => Apply<R>(b, default, Operation.Add, count);
        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        public R minus<R>(in Packed<T,Storage> b, uint count) where R : unmanaged => Apply<R>(b, default, Operation.Subtract, count);
        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        public R times<R>(in Packed<T,Storage> b, uint count) where R : unmanaged => Apply<R>(b, default, Operation.Multiply, count);
        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        public R multiplyAdd<R>(in Packed<T,Storage> b, in Packed<T,Storage> c, uint count) where R : unmanaged =>
            Apply<R>(b, c, Operation.MultiplyAdd, count);

        private enum Operation { Add, Subtract, Multiply, MultiplyAdd }

        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        private static Vector128<T> Combine(Vector128<T> a, Vector128<T> b, Vector128<T> c, Operation op) =>
            op switch {
                Operation.Add => a + b,
                Operation.Subtract => a - b,
                Operation.Multiply => a * b,
                _ => a * b + c
            };

        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        private static Vector256<T> Combine(Vector256<T> a, Vector256<T> b, Vector256<T> c, Operation op) =>
            op switch {
                Operation.Add => a + b,
                Operation.Subtract => a - b,
                Operation.Multiply => a * b,
                _ => a * b + c
            };

        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        private static Vector512<T> Combine(Vector512<T> a, Vector512<T> b, Vector512<T> c, Operation op) =>
            op switch {
                Operation.Add => a + b,
                Operation.Subtract => a - b,
                Operation.Multiply => a * b,
                _ => a * b + c
            };

        private static T Small(T a, T b, T c, Operation op)
        {
            Half x = Unsafe.BitCast<T,Half>(a), y = Unsafe.BitCast<T,Half>(b), z = Unsafe.BitCast<T,Half>(c);
            Half result = op switch {
                Operation.Add => x + y,
                Operation.Subtract => x - y,
                Operation.Multiply => x * y,
                _ => x * y + z
            };
            return Unsafe.BitCast<Half,T>(result);
        }

        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        private R Apply<R>(in Packed<T,Storage> b, in Packed<T,Storage> c, Operation op, uint count) where R : unmanaged
        {
            if (!Wide && Vector128<T>.IsSupported)
            {
                unsafe
                {
                    if (sizeof(Storage) == 16)
                        return Unsafe.BitCast<Vector128<T>,R>(Combine(Read<Vector128<T>>(),
                            b.Read<Vector128<T>>(), c.Read<Vector128<T>>(), op));
                }
                unsafe
                {
                    if (sizeof(Storage) == 32)
                        return Unsafe.BitCast<Vector256<T>,R>(Combine(Read<Vector256<T>>(),
                            b.Read<Vector256<T>>(), c.Read<Vector256<T>>(), op));
                }
                unsafe
                {
                    if (sizeof(Storage) == 64)
                        return Unsafe.BitCast<Vector512<T>,R>(Combine(Read<Vector512<T>>(),
                            b.Read<Vector512<T>>(), c.Read<Vector512<T>>(), op));
                }
            }
            return Blocks<R>(b, c, op, count);
        }

        private R Blocks<R>(Packed<T,Storage> b, Packed<T,Storage> c, Operation op, uint count) where R : unmanaged
        {
            R value = default;
            unsafe
            {
                var result = Output<T,R>(&value, count);
                uint i = 0;
                if (count == 0) return default;
                if (Vector128<T>.IsSupported)
                {
                    uint width = (uint)Vector128<T>.Count;
                    ref T x = ref First(ref data);
                    ref T y = ref First(ref b.data);
                    ref T z = ref (op == Operation.MultiplyAdd ? ref First(ref c.data) : ref x);
                    for (; count - i >= width; i += width)
                    {
                        var a0 = Vector128.LoadUnsafe(ref x, i);
                        var b0 = Vector128.LoadUnsafe(ref y, i);
                        var c0 = op == Operation.MultiplyAdd ? Vector128.LoadUnsafe(ref z, i) : default;
                        Combine(a0,b0,c0,op).Store(result + i);
                    }
                    for (; i < count; ++i)
                        result[i] = Combine(Vector128.CreateScalar(lane(i,count)), Vector128.CreateScalar(b.lane(i,count)),
                            Vector128.CreateScalar(op == Operation.MultiplyAdd ? c.lane(i,count) : default), op).GetElement(0);
                }
                else
                {
                    // The common source lowers bfloat arithmetic before this boundary.
                    for (; i < count; ++i) result[i] = Small(lane(i,count), b.lane(i,count), op == Operation.MultiplyAdd ? c.lane(i,count) : default, op);
                }
            }
            return value;
        }

        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        public R less<R>(in Packed<T,Storage> b, uint count) where R : unmanaged => Compare<R>(b, count, false);
        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        public R equal<R>(in Packed<T,Storage> b, uint count) where R : unmanaged => Compare<R>(b, count, true);

        private static float Widen(T value) => typeof(T) == typeof(Half) ? (float)Unsafe.BitCast<T,Half>(value) :
            BitConverter.UInt32BitsToSingle((uint)Unsafe.BitCast<T,ushort>(value) << 16);

        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        private R Compare<R>(in Packed<T,Storage> other, uint count, bool equal) where R : unmanaged
        {
            if (BlockMask) return Compact<R>(other,equal);
            R value = default;
            unsafe
            {
                var result = Output<byte,R>(&value, count);
                uint i = 0;
                if (Vector128.IsHardwareAccelerated && Vector128<T>.IsSupported && count != 0)
                {
                    uint width = (uint)Vector128<T>.Count;
                    ref T left = ref First(ref data);
                    ref T right = ref First(ref Unsafe.AsRef(in other.data));
                    for (; count - i >= width; i += width)
                    {
                        var a = Vector128.LoadUnsafe(ref left, i);
                        var b = Vector128.LoadUnsafe(ref right, i);
                        var mask = equal ? Vector128.Equals(a,b) : Vector128.LessThan(a,b);
                        uint flags = mask.ExtractMostSignificantBits();
                        for (uint j = 0; j < width; j++)
                            result[i + j] = (byte)((flags >> (int)j) & 1);
                    }
                }
                for (; i < count; ++i)
                {
                    var x = lane(i,count);
                    var y = other.lane(i,count);
                    bool bit;
                    if (Vector128<T>.IsSupported)
                    {
                        var a = Vector128.CreateScalar(x);
                        var b = Vector128.CreateScalar(y);
                        var mask = equal ? Vector128.Equals(a,b) : Vector128.LessThan(a,b);
                        bit = mask.AsByte().GetElement(0) != 0;
                    }
                    else bit = equal ? Widen(x) == Widen(y) : Widen(x) < Widen(y);
                    result[i] = (byte)(bit ? 1 : 0);
                }
            }
            return value;
        }
    }
}
