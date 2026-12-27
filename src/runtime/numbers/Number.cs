using System.Numerics;

namespace Tsonic.Generated;

internal static class Number
{
    internal static T Read<T>(T value) where T : unmanaged => value;

    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.AggressiveInlining)]
    internal static T Divide<T>(T value, T divisor, bool exact, bool remainder, uint site)
        where T : unmanaged, IBinaryInteger<T>, IMinMaxValue<T>
    {
        if (divisor == T.Zero) throw Fault.At(site, Messages.ZeroDivisor);
        if (T.IsNegative(value) && value == T.MinValue && divisor == ~T.Zero)
        {
            if (remainder) return T.Zero;
            if (exact) throw Fault.At(site, Messages.Overflow);
            return value;
        }
        return remainder ? value % divisor : value / divisor;
    }

    internal static T Power<T>(T value, uint exponent, bool exact, uint site)
        where T : unmanaged, IBinaryInteger<T>
    {
        T result = T.One;
        try
        {
            while (exponent != 0)
            {
                if ((exponent & 1) != 0) result = exact ? checked(result * value) : unchecked(result * value);
                exponent >>= 1;
                if (exponent != 0) value = exact ? checked(value * value) : unchecked(value * value);
            }
        }
        catch (System.OverflowException) { throw Fault.At(site, Messages.Overflow); }
        return result;
    }

    private static int Count<T>(uint count, uint site) where T : unmanaged
    {
        if (count >= System.Runtime.CompilerServices.Unsafe.SizeOf<T>() * 8) throw Fault.At(site, Messages.ShiftRange);
        return (int)count;
    }

    internal static T Left<T>(T value, uint count, bool exact, uint site) where T : unmanaged, IBinaryInteger<T>
    {
        int shift = Count<T>(count, site);
        T result = value << shift;
        if (exact && (result >> shift) != value) throw Fault.At(site, Messages.Overflow);
        return result;
    }

    internal static T Right<T>(T value, uint count, bool logical, uint site) where T : unmanaged, IBinaryInteger<T>
    {
        int shift = Count<T>(count, site);
        return logical ? value >>> shift : value >> shift;
    }
}
