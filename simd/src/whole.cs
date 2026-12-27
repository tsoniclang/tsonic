namespace tsonic.simd;

using System;
using System.Numerics;
using System.Runtime.Intrinsics;

// The verified count covers both inputs and the fresh result. Vector loads stop before the scalar tail.
public static class whole
{
    public static R intersection<T,A,B,R>(A a, B b, uint count) where T : unmanaged, IBinaryInteger<T>
        where A : unmanaged where B : unmanaged where R : unmanaged
    {
        R value = default;
        unsafe
        {
            var result = vector.Output<T,R>(&value, count);
            var xData = vector.Data<T,A>(&a);
            var yData = vector.Data<T,B>(&b);
            uint i = 0;
            if (Vector128.IsHardwareAccelerated && Vector128<T>.IsSupported)
            {
                uint width = (uint)Vector128<T>.Count;
                for (; count - i >= width; i += width)
                {
                    var left = Vector128.Load(xData + i);
                    var right = Vector128.Load(yData + i);
                    (left & right).Store(result + i);
                }
            }
            for (; i < count; ++i) result[i] = xData[i] & yData[i];
        }
        return value;
    }

    public static R leftShift<T,A,R>(A a, uint distance, uint count) where T : unmanaged, IBinaryInteger<T>
        where A : unmanaged where R : unmanaged
    {
        R value = default;
        unsafe
        {
            var result = vector.Output<T,R>(&value, count);
            var xData = vector.Data<T,A>(&a);
            uint i = 0;
            if (Vector128.IsHardwareAccelerated && Vector128<T>.IsSupported)
            {
                uint width = (uint)Vector128<T>.Count;
                for (; count - i >= width; i += width)
                    (Vector128.Load(xData + i) << (int)distance).Store(result + i);
            }
            for (; i < count; ++i) result[i] = xData[i] << (int)distance;
        }
        return value;
    }

    public static R limitedSum<T,A,B,R>(A a, B b, byte kind, uint count) where T : unmanaged, IBinaryInteger<T>
        where A : unmanaged where B : unmanaged where R : unmanaged
    {
        R value = default;
        unsafe
        {
            var result = vector.Output<T,R>(&value, count);
            var xData = vector.Data<T,A>(&a);
            var yData = vector.Data<T,B>(&b);
            uint i = 0;
            if (Vector128.IsHardwareAccelerated && Vector128<T>.IsSupported)
            {
                uint width = (uint)Vector128<T>.Count;
                for (; count - i >= width; i += width)
                {
                    var left = Vector128.Load(xData + i);
                    var right = Vector128.Load(yData + i);
                    Vector128.AddSaturate(left, right).Store(result + i);
                }
            }
            for (; i < count; ++i)
            {
                var x = Int128.CreateChecked(xData[i]);
                var y = Int128.CreateChecked(yData[i]);
                result[i] = T.CreateSaturating(x + y);
            }
        }
        return value;
    }
}
