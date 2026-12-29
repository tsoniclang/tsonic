using System;
using System.Diagnostics;

Exception[] errors = [new Exception("open"), new Exception("closed")];
int state = 0;
int total = 0;
long begin = Stopwatch.GetTimestamp();
for (int i = 0; i < 65536; i++)
{
    state = (state * 25173 + 13849) & 65535;
    int index = state >> 15;
    if (errors[index] is not System.ComponentModel.Win32Exception) total++;
}
var elapsed = Stopwatch.GetElapsedTime(begin);
if (total != 65536) throw new Exception("Wrong total");
Console.WriteLine($"{elapsed.Ticks * 100} {total}");
