using System;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Runtime.Intrinsics;
using System.Threading;
using Buffer = (nint Address, uint Count);

// All owning buffers transfer to the caller. Inputs are valid only during
// this call. The shared library supplies checked offsets or an unsafe site.
public static unsafe class vector
{
    internal static T* Reserve<T>(uint count) where T : unmanaged
    {
        if (count == 0) return null;
        nuint width = (nuint)sizeof(T);
        if (count > nuint.MaxValue / width) Environment.FailFast("Tsonic storage exhausted");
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

    public static Buffer loaded<T>(Buffer values, uint start, uint count, byte kind, uint extent) where T : unmanaged
    {
        if (extent != count) throw new InvalidOperationException("Inconsistent lane count");
        var result = Reserve<T>(extent);
        if (count != 0) NativeMemory.Copy((T*)values.Address + start, result, (nuint)count * (nuint)sizeof(T));
        return ((nint)result, extent);
    }

    public static Buffer gathered<T>(Buffer source, Buffer indices, byte kind, uint extent) where T : unmanaged =>
        reordered<T>(source, indices, extent);

    public static Buffer reordered<T>(Buffer values, Buffer positions, uint extent) where T : unmanaged
    {
        var result = Reserve<T>(extent);
        for (uint i = 0; i < extent; ++i) result[i] = ((T*)values.Address)[((uint*)positions.Address)[i]];
        return ((nint)result, extent);
    }

    // Storage has the exact closed inline layout chosen by the target.
    // The logical length is a constant argument, independent of CPU width.
    public struct Packed<T,Storage> where T : unmanaged where Storage : unmanaged
    {
        private Storage data;

        private static bool Wide => typeof(Storage) == typeof(nint);

        // The external representation is immutable. A copy adds one claim.
        // Range access begins after the private counter, at scalar alignment.
        private static ref T First(ref Storage value)
        {
            if (Wide) return ref *(T*)(Unsafe.As<Storage,nint>(ref value) + sizeof(long));
            return ref Unsafe.As<Storage,T>(ref value);
        }

        public Packed(Buffer values, byte kind, uint count)
        {
            if (values.Count != count || (!Wide && count != 0 && (nuint)sizeof(Storage) != (nuint)sizeof(T) * count))
                throw new InvalidOperationException("Mismatched fixed storage");
            if (!Wide)
            {
                data = count == 0 ? default : Unsafe.ReadUnaligned<Storage>((void*)values.Address);
                return;
            }
            data = default;
            var size = (nuint)count * (nuint)sizeof(T);
            try
            {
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

        public readonly Packed<T,Storage> Copy()
        {
            if (Wide)
            {
                var pointer = (long*)Unsafe.As<Storage,nint>(ref Unsafe.AsRef(in data));
                if (pointer != null && Interlocked.Increment(ref *pointer) <= 1)
                    Environment.FailFast("Tsonic storage exhausted");
            }
            return this;
        }

        public Packed<T,Storage> Take() { var old = this; this = default; return old; }
        public void Set(Packed<T,Storage> next) { End(); this = next; }
        public void End()
        {
            if (!Wide) return;
            var pointer = (long*)Unsafe.As<Storage,nint>(ref data);
            data = default;
            if (pointer != null && Interlocked.Decrement(ref *pointer) == 0) NativeMemory.Free(pointer);
        }

        public T lane(uint index, uint count) => Unsafe.Add(ref First(ref data), (nint)index);

        public Buffer lanes(uint count)
        {
            var destination = Reserve<T>(count);
            store(((nint)destination, count), 0, count);
            return ((nint)destination, count);
        }

        public void store(Buffer values, uint start, uint count)
        {
            if (count == 0) return;
            var destination = (T*)values.Address + start;
            if (Wide) NativeMemory.Copy(Unsafe.AsPointer(ref First(ref data)), destination, (nuint)count * (nuint)sizeof(T));
            else Unsafe.WriteUnaligned(destination, data);
        }

        public Buffer choose(Buffer bits, Packed<T,Storage> other, uint count)
        {
            var result = Reserve<T>(count);
            for (uint i = 0; i < count; ++i)
                result[i] = ((byte*)bits.Address)[i] != 0 ? lane(i,count) : other.lane(i,count);
            return ((nint)result, count);
        }

        public Buffer plus(Packed<T,Storage> b, uint count) => Apply(b, default, Operation.Add, count);
        public Buffer minus(Packed<T,Storage> b, uint count) => Apply(b, default, Operation.Subtract, count);
        public Buffer times(Packed<T,Storage> b, uint count) => Apply(b, default, Operation.Multiply, count);
        public Buffer multiplyAdd(Packed<T,Storage> b, Packed<T,Storage> c, uint count) =>
            Apply(b, c, Operation.MultiplyAdd, count);

        private enum Operation { Add, Subtract, Multiply, MultiplyAdd }

        private static Vector128<T> Combine(Vector128<T> a, Vector128<T> b, Vector128<T> c, Operation op) =>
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

        private Buffer Apply(Packed<T,Storage> b, Packed<T,Storage> c, Operation op, uint count)
        {
            var result = Reserve<T>(count);
            uint i = 0;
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
            return ((nint)result, count);
        }

        public Buffer less(Packed<T,Storage> b, uint count) => Compare(b, count, false);
        public Buffer equal(Packed<T,Storage> b, uint count) => Compare(b, count, true);

        private static float Widen(T value) => typeof(T) == typeof(Half) ? (float)Unsafe.BitCast<T,Half>(value) :
            BitConverter.UInt32BitsToSingle((uint)Unsafe.BitCast<T,ushort>(value) << 16);

        private Buffer Compare(Packed<T,Storage> other, uint count, bool equal)
        {
            var result = Reserve<byte>(count);
            for (uint i = 0; i < count; ++i)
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
            return ((nint)result, count);
        }
    }
}
