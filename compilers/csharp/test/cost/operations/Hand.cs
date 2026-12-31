using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text;

namespace Cost;

internal static partial class Hand
{
    private interface IChange { int Next(int n); }
    private sealed class Mix(int seed) : IChange { public int Next(int n) => ((n * 33) ^ seed) & 8191; }
    private sealed class Shift(int seed) : IChange { public int Next(int n) => (n * 17 + seed) & 8191; }

    private static int Repeat(int count, IChange change)
    {
        int n = 1;
        for (int i = 0; i < count; ++i) n = change.Next(n);
        return n;
    }

    internal static int Methods(int count, int seed) =>
        Repeat(count, (seed & 1) != 0 ? new Mix(seed) : new Shift(seed));

    private static int Fold(int count, Func<int, int> change)
    {
        int n = 1;
        for (int i = 0; i < count; ++i) n = change(n);
        return n;
    }

    internal static int Captures(int count, int seed) => Fold(count, n => ((n * 33) ^ seed) & 8191);

    internal static uint Joined(int count, string name)
    {
        var parts = new List<string>();
        for (int i = 0; i < count; ++i) parts.Add(name);
        return (uint)Encoding.UTF8.GetByteCount(string.Join(", ", parts));
    }

    private static uint Cut(string text)
    {
        int start = text.IndexOf('{'), end = text.IndexOf('}');
        return start < 0 || end < 0 ? 0 : (uint)Encoding.UTF8.GetByteCount(text.AsSpan(start, end - start));
    }

    internal static uint Cuts(uint count, string name)
    {
        string[] lines = ["{" + name + "}", "title: {" + name + " again}!", "{}", "empty"];
        uint bytes = 0;
        for (uint i = 0; i < count; ++i) bytes += Cut(lines[i & 3]);
        return bytes;
    }

    internal static uint LargeCut(int count, string text)
    {
        uint bytes = 0;
        for (int i = 0; i < count; ++i) bytes += Cut(text);
        return bytes;
    }

    private static int CompareScalars(string left, string right)
    {
        if (ReferenceEquals(left, right)) return 0;
        int at = left.AsSpan().CommonPrefixLength(right.AsSpan());
        if (at == left.Length || at == right.Length) return left.Length.CompareTo(right.Length);
        if (char.IsLowSurrogate(left[at])) --at;
        return char.ConvertToUtf32(left, at).CompareTo(char.ConvertToUtf32(right, at));
    }

    internal static int Compared(uint count, string name)
    {
        string[] lines = [name, name + ".", "a name of great length", "after"];
        int sum = 0;
        for (uint i = 0; i < count; ++i) sum += CompareScalars(lines[i & 3], name);
        return sum;
    }

    internal static uint Spelling(int count)
    {
        uint bytes = 0;
        for (int i = 0; i < count; ++i)
            bytes += (uint)Encoding.UTF8.GetByteCount(i.ToString(CultureInfo.InvariantCulture));
        return bytes;
    }

    private readonly record struct Row(int Key, int Amount);

    internal static int Records(int count)
    {
        var rows = new List<Row>();
        for (int i = 0; i < count; ++i) rows.Add(new(i & 31, i & 127));
        int total = 0;
        foreach (var row in rows) if (row.Key < 10) total += row.Amount;
        return total;
    }

    internal static int CountedWords(uint count, string name)
    {
        var keys = new List<string>();
        for (uint i = 0; i < 1009; ++i) keys.Add(string.Create(CultureInfo.InvariantCulture, $"{name} {i}"));
        var seen = new Dictionary<string, int>(StringComparer.Ordinal);
        for (uint i = 0; i < count; ++i)
        {
            var key = keys[(int)(i % 1009)];
            seen[key] = seen.GetValueOrDefault(key) + 1;
        }
        return seen.GetValueOrDefault(keys[5]);
    }

    internal static int Removals(int count)
    {
        var rows = new Dictionary<int, int>();
        for (int i = 0; i < count; ++i) rows[i] = i & 127;
        int sum = 0;
        for (int i = 0; i < count; i += 2) if (rows.Remove(i, out int removed)) sum += removed;
        return sum + rows.Count;
    }

    private readonly record struct Choice(bool IsNumber, int Number);
    private static Choice Arm(int i) => (i & 3) == 0 ? new(false, 0) : new(true, i & 15);

    internal static int Choices(int count)
    {
        int sum = 0;
        for (int i = 0; i < count; ++i)
        {
            var item = Arm(i);
            sum += item.IsNumber ? item.Number : 1;
        }
        return sum;
    }

    private static int? Maybe(int i) => (i & 3) == 0 ? null : i & 15;

    internal static int Optional(int count)
    {
        int sum = 0;
        for (int i = 0; i < count; ++i) sum += Maybe(i) ?? 1;
        return sum;
    }

    private static int Checked(int i) => (i & 7) == 0 ? throw new Exception("bad") : i & 3;

    internal static int Caught(int count)
    {
        int sum = 0;
        for (int i = 0; i < count; ++i)
        {
            try { sum += Checked(i); }
            catch (Exception error) { sum += Encoding.UTF8.GetByteCount(error.Message); }
        }
        return sum;
    }

    private sealed record Shared(int Value);
    private static int Read(Shared item) => item.Value;

    internal static int Owners(int count, int seed)
    {
        Shared[] items = [new(seed), new(seed + 2)];
        int sum = 0;
        for (int i = 0; i < count; ++i) sum += Read(items[(sum >> 3) & 1]);
        return sum;
    }

    internal static int LabelledBreak(int count, int seed)
    {
        Shared[] items = [new(seed), new(seed + 2)];
        int sum = 0;
        for (int i = 0; i < count; ++i)
        {
            int stop = (i + seed) & 15;
            for (int r = 0; r < 3; ++r)
            {
                var part = items[(sum >> 3) & 1];
                for (int c = 0; c < 4; ++c)
                {
                    sum += (part.Value + c) & 15;
                    if (r * 4 + c == stop) goto next;
                }
                sum += r;
            }
        next:;
        }
        return sum;
    }

    // Model the local strong count explicitly, without depending on compiler internals.
    private sealed class Claim(int data)
    {
        private int count = 1;
        internal readonly int Data = data;

        internal Claim Copy()
        {
            if (count == 0) throw new InvalidOperationException();
            count = checked(count + 1);
            return this;
        }

        internal void End()
        {
            if (count == 0) throw new InvalidOperationException();
            --count;
        }
    }

    // Same loop with the explicit claim and both possible departures.
    internal static int CountedBreak(int count, int seed)
    {
        Claim[] items = [new(seed), new(seed + 2)];
        try
        {
            int sum = 0;
            for (int i = 0; i < count; ++i)
            {
                int stop = (i + seed) & 15;
                for (int r = 0; r < 3; ++r)
                {
                    var part = items[(sum >> 3) & 1].Copy();
                    try
                    {
                        for (int c = 0; c < 4; ++c)
                        {
                            sum += (part.Data + c) & 15;
                            if (r * 4 + c == stop) goto next;
                        }
                        sum += r;
                    }
                    finally { part.End(); }
                }
            next:;
            }
            return sum;
        }
        finally { items[1].End(); items[0].End(); }
    }

    internal static string FloatText(double x) => x.ToString("R", CultureInfo.InvariantCulture);
}
