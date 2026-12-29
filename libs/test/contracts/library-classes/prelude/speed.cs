using System;
using System.Diagnostics;

string[] inputs = ["item/7", "items/7"];
int state = 0;
int total = 0;
long begin = Stopwatch.GetTimestamp();
for (int i = 0; i < 65536; i++)
{
    state = (state * 25173 + 13849) & 65535;
    int index = state >> 15;
    if (inputs[index].StartsWith("item/", StringComparison.Ordinal)) total++;
}
var elapsed = Stopwatch.GetElapsedTime(begin);
if (total != 32768) throw new Exception("Wrong total");
Console.WriteLine($"{elapsed.Ticks * 100} {total}");
