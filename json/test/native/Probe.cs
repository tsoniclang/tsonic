using tsonic.json;
using System;
using System.Diagnostics;

static class Probe
{
    const uint expected = 65536;
    static readonly string text = new string('a', (int)expected) + '"';

    static uint Provider() => units.plainEnd(text, 0);

    static uint Direct()
    {
        var chars = text.AsSpan();
        for (int i = 0; i < chars.Length; i++)
            if (chars[i] is < ' ' or > '\x7f' or '"' or '\\') return (uint)i;
        return (uint)chars.Length;
    }

    static void Main()
    {
        const string value = "aé茶😀?";
        if (units.unit(value, 0) != 97 || units.unit(value, 1) != 129 || units.unit(value, 2) != 129 ||
            units.unit(value, 3) != 134 || units.unit(value, 5) != 63 || units.unit(value, 6) != 128 ||
            units.part(value, 1, 5) != "é茶😀" || units.part(value, 6, 6) != "") throw new Exception();
        foreach (char end in "\"\\\né")
            if (units.plainEnd("x \x7f" + end, 1) != 3) throw new Exception();
        if (units.plainEnd("", 0) != 0 || units.plainEnd("ok", 1) != 2) throw new Exception();
        foreach (string lone in new[] { "\ud800", "\ud800x", "\udc00" })
            if (units.unit(lone, 0) != 129) throw new Exception("Lone surrogate");
        if (units.unit("\ud800", 1) != 128) throw new Exception("End after lone surrogate");
        Measure(100);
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
