namespace Tsonic.Generated;

internal static class Place
{
    internal static T Exchange<T>(ref T destination, T next)
    {
        var previous = destination;
        destination = next;
        return previous;
    }
}
