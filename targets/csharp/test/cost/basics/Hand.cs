using System.Globalization;

namespace Cost;

internal static partial class Hand
{
    internal static int Chains(int limit)
    {
        int best = 0;
        for (int start = 1; start < limit; ++start)
        {
            long value = start;
            int length = 0;
            while (value != 1)
            {
                value = value % 2 == 0 ? value / 2 : value * 3 + 1;
                ++length;
            }
            if (length > best) best = length;
        }
        return best;
    }

    private static int Fib(int n) => n < 2 ? n : Fib(n - 1) + Fib(n - 2);
    internal static int Calls(int n) => Fib(n);

    internal static int Divisions(int count, int by)
    {
        int sum = 0;
        for (int i = 0; i < count; ++i) sum += i / (by + (i & 7)) + i % (by + (i & 3));
        return sum;
    }

    internal static double Series(int count)
    {
        double sum = 0, sign = 1;
        for (int i = 0; i < count; ++i)
        {
            sum += sign / (2.0 * i + 1);
            sign = -sign;
        }
        return sum * 4;
    }

    private static string Label(string name, int value) =>
        string.Create(CultureInfo.InvariantCulture, $"{name}: {value};");

    internal static int Texts(int count, string name)
    {
        int found = 0;
        for (int i = 0; i < count; ++i) if (Label(name, i) != name) ++found;
        return found;
    }
}
