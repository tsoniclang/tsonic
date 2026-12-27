using System;
using System.Numerics;
using System.Runtime.Intrinsics;
using Buffer = (nint Address, uint Count);

public static unsafe class whole
{
    public static Buffer intersection<T>(Buffer a, Buffer b, uint count) where T : unmanaged, IBinaryInteger<T>
    {
        var result = vector.Reserve<T>(count);
        for (uint i = 0; i < count; ++i) result[i] = ((T*)a.Address)[i] & ((T*)b.Address)[i];
        return ((nint)result, count);
    }

    public static Buffer leftShift<T>(Buffer a, uint distance, uint count) where T : unmanaged, IBinaryInteger<T>
    {
        var result = vector.Reserve<T>(count);
        for (uint i = 0; i < count; ++i) result[i] = ((T*)a.Address)[i] << (int)distance;
        return ((nint)result, count);
    }

    public static Buffer limitedSum<T>(Buffer a, Buffer b, byte kind, uint count) where T : unmanaged, IBinaryInteger<T>
    {
        var result = vector.Reserve<T>(count);
        uint i = 0;
        if (Vector128.IsHardwareAccelerated && Vector128<T>.IsSupported)
        {
            uint width = (uint)Vector128<T>.Count;
            for (; count - i >= width; i += width)
            {
                var left = Vector128.Load((T*)a.Address + i);
                var right = Vector128.Load((T*)b.Address + i);
                Vector128.AddSaturate(left, right).Store(result + i);
            }
        }
        for (; i < count; ++i)
        {
            var x = Int128.CreateChecked(((T*)a.Address)[i]);
            var y = Int128.CreateChecked(((T*)b.Address)[i]);
            result[i] = T.CreateSaturating(x + y);
        }
        return ((nint)result, count);
    }
}
