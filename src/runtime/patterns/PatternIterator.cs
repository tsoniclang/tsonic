using System.Collections.Generic;

namespace Tsonic.Generated;

internal partial struct Pattern
{
    internal static Cursor<Hit> FindAll(Pattern pattern, Text source) =>
        new Matches(pattern.Copy(), source.Copy()).Start();

    private sealed class Matches(Pattern pattern, Text source) : Iterator<Hit>
    {
        protected override IEnumerator<Hit> Produce()
        {
            try
            {
                if (Interrupted) yield break;
                uint at = 0;
                while (pattern.code.Value.Search(source, at) is { } result)
                {
                    yield return new Hit(source, result);
                    if (!Advance(source, result.Positions[0]!.Value, out at)) yield break;
                }
            }
            finally
            {
                source.End();
                pattern.End();
            }
        }
    }
}
