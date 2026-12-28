using System;
using System.Diagnostics;

static bool Exact(object input) =>
    input is double x && x >= int.MinValue && x <= int.MaxValue &&
    BitConverter.DoubleToInt64Bits(x) != long.MinValue && (int)x == x;

object[] inputs = [3.0, 3.5];
int state = 0;
int total = 0;
long begin = Stopwatch.GetTimestamp();
for (int i = 0; i < 65536; i++)
{
    state = (state * 25173 + 13849) & 65535;
    int index = state >> 15;
    if (Exact(inputs[index])) total++;
}
var elapsed = Stopwatch.GetElapsedTime(begin);
if (total != 32768) throw new Exception("Wrong total");
Console.WriteLine($"{elapsed.Ticks * 100} {total}");
