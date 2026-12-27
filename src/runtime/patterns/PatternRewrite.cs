namespace Tsonic.Generated;

internal partial struct Pattern
{
    internal delegate Text Rewriter(Binding target, in Hit hit);
    internal static Text Rewrite(Text source, Pattern pattern, Binding target, Rewriter action) =>
        Replace(source, pattern, false, default, hit => action(target, in hit));
    internal static Text RewriteAll(Text source, Pattern pattern, Binding target, Rewriter action) =>
        Replace(source, pattern, true, default, hit => action(target, in hit));
}
