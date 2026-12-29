using System;
using System.Collections.Generic;
using System.Globalization;

namespace Cost;

internal static partial class Hand
{
    internal static uint Sieve(uint limit)
    {
        var marked = new List<bool>();
        for (uint i = 0; i < limit; ++i) marked.Add(false);
        uint found = 0;
        for (uint i = 2; i < limit; ++i)
        {
            if (marked[(int)i]) continue;
            ++found;
            for (uint j = i + i; j < limit; j += i) marked[(int)j] = true;
        }
        return found;
    }

    private static List<List<double>> Square(uint size, double first)
    {
        var rows = new List<List<double>>();
        for (uint i = 0; i < size; ++i)
        {
            var row = new List<double>();
            for (uint j = 0; j < size; ++j) row.Add(first + i * j % 7);
            rows.Add(row);
        }
        return rows;
    }

    internal static double Matrix(uint size)
    {
        var left = Square(size, 1);
        var right = Square(size, 2);
        double sum = 0;
        for (int i = 0; i < size; ++i)
        for (int j = 0; j < size; ++j)
        {
            double cell = 0;
            for (int k = 0; k < size; ++k) cell += left[i][k] * right[k][j];
            sum += cell;
        }
        return sum;
    }

    private static void Sift(Span<uint> rows, int at, int count)
    {
        while (true)
        {
            int child = at * 2 + 1;
            if (child >= count) return;
            if (child + 1 < count && rows[child + 1] > rows[child]) ++child;
            if (rows[at] >= rows[child]) return;
            (rows[at], rows[child]) = (rows[child], rows[at]);
            at = child;
        }
    }

    internal static uint Sorted(uint count)
    {
        var rows = new uint[count];
        for (uint i = 0; i < count; ++i) rows[i] = i * 7919 % 100_003;
        for (int at = rows.Length / 2; at > 0; --at) Sift(rows, at - 1, rows.Length);
        for (int last = rows.Length - 1; last > 0; --last)
        {
            (rows[0], rows[last]) = (rows[last], rows[0]);
            Sift(rows, 0, last);
        }
        return rows[rows.Length / 3];
    }

    private struct Point(double x, double y)
    {
        internal double X = x, Y = y;
        internal readonly double Size() => X * X + Y * Y;
    }

    internal static double Points(int count)
    {
        var rows = new Point[count];
        for (int i = 0; i < count; ++i) rows[i] = new Point(i % 10, 0.5);
        foreach (ref var point in rows.AsSpan()) point.Y += point.X;
        double sum = 0;
        foreach (var point in rows) sum += point.Size();
        return sum;
    }

    internal static int Words(int count, string name)
    {
        var rows = new List<string>();
        for (int i = 0; i < count; ++i) rows.Add(string.Create(CultureInfo.InvariantCulture, $"{name} {i}"));
        int found = 0;
        foreach (var row in rows) if (row != name) ++found;
        return found;
    }

    internal static int Counted(int count)
    {
        var seen = new Dictionary<int, int>();
        for (int i = 0; i < count; ++i)
        {
            int key = i % 1009;
            seen[key] = seen.GetValueOrDefault(key) + 1;
        }
        return seen.GetValueOrDefault(5);
    }

    internal static List<byte> Spread(List<byte> source) => [.. source];
    internal static List<byte> Middle(List<byte> source, uint first, uint last)
    {
        if (first > last || last > source.Count) throw new ArgumentOutOfRangeException();
        var result = new List<byte>(checked((int)(last - first) + 2)) { 1 };
        for (int i = (int)first; i < (int)last; ++i) result.Add(source[i]);
        result.Add(2);
        return result;
    }
    internal static List<byte> Transfer(List<byte> source) => source;
    internal static List<string> CopyWords(List<string> source) => [.. source];
}
