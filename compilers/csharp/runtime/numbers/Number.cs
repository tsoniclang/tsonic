#nullable enable
using System.Numerics;

namespace Tsonic.Runtime;

internal static class Number
{
    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.AggressiveInlining)]
    internal static T Truncate<T>(double value, string? site = null)
        where T : struct, IBinaryInteger<T>, IMinMaxValue<T>
    {
        double n = System.Math.Truncate(value);
        double lower = double.CreateChecked(T.MinValue);
        // An exclusive power of two stays exact even when the largest integer rounds up.
        double upper = lower < 0 ? -lower : double.CreateChecked(T.MaxValue) + 1.0;
        if (!(lower <= n && n < upper))
        {
            throw Fault.At(Messages.ConversionRange, site);
        }
        return T.CreateTruncating(n);
    }

    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.AggressiveInlining)]
    internal static T Divide<T>(T value, T divisor, bool remainder, string? site = null)
        where T : struct, IBinaryInteger<T>, IMinMaxValue<T>
    {
        if (divisor == T.Zero)
        {
            throw Fault.At(Messages.ZeroDivisor, site);
        }
        if (T.IsNegative(value) && value == T.MinValue && divisor == ~T.Zero)
        {
            return remainder ? T.Zero : value;
        }
        return remainder ? value % divisor : value / divisor;
    }

    internal static T Power<T>(T value, uint exponent) where T : struct, IBinaryInteger<T>
    {
        T result = T.One;
        while (exponent != 0)
        {
            if ((exponent & 1) != 0)
            {
                result = result * value;
            }
            exponent >>= 1;
            if (exponent != 0)
            {
                value = value * value;
            }
        }
        return result;
    }

    internal static T WrappingPower<T>(T value, uint exponent) where T : struct, IBinaryInteger<T>
    {
        T result = T.One;
        while (exponent != 0)
        {
            if ((exponent & 1) != 0)
            {
                result = unchecked(result * value);
            }
            exponent >>= 1;
            if (exponent != 0)
            {
                value = unchecked(value * value);
            }
        }
        return result;
    }

    private static int Count<T>(uint count, string? site = null) where T : struct, IBinaryInteger<T>
    {
        if (count >= T.Zero.GetByteCount() * 8)
        {
            throw Fault.At(Messages.ShiftRange, site);
        }
        return (int)count;
    }

    internal static T Left<T>(T value, uint count, string? site = null) where T : struct, IBinaryInteger<T>
        => value << Count<T>(count, site);

    internal static T Right<T>(T value, uint count, bool logical, string? site = null) where T : struct, IBinaryInteger<T>
    {
        int shift = Count<T>(count, site);
        return logical ? value >>> shift : value >> shift;
    }
}
