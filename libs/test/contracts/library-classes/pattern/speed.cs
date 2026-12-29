using System;
using System.Diagnostics;

string[] inputs = ["ab", "ax"];
var pattern = new System.Text.RegularExpressions.Regex(@"\Aab\z");
int state = 0;
int total = 0;
long begin = Stopwatch.GetTimestamp();
for (int i = 0; i < 65536; i++)
{
    state = (state * 25173 + 13849) & 65535;
    int index = state >> 15;
    if (pattern.IsMatch(inputs[index])) total++;
}
var elapsed = Stopwatch.GetElapsedTime(begin);
if (total != 32768) throw new Exception("Wrong total");
Console.WriteLine($"{elapsed.Ticks * 100} {total}");
