using System;
using System.Diagnostics;

int[] counts = [1, 2];
int state = 0;
int total = 0;
long begin = Stopwatch.GetTimestamp();
for (int i = 0; i < 65536; i++)
{
    state = (state * 25173 + 13849) & 65535;
    int index = state >> 15;
    if (counts[index] == 2) total++;
}
var elapsed = Stopwatch.GetElapsedTime(begin);
if (total != 32768) throw new Exception("Wrong total");
Console.WriteLine($"{elapsed.Ticks * 100} {total}");
