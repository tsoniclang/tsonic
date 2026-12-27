using System.Threading.Tasks;

// Both sides run on the same dispatcher. Count completed turns, not requests.
public static class clock
{
    public static int Turns { get; set; }

    public static async Task tick()
    {
        await Task.Yield();
        ++Turns;
    }
}
