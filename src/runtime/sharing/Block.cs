namespace Tsonic.Generated;

// Native storage never moves. One implicit weak claim covers all strong
// owners and payload cleanup. Only the last weak release frees the block.
internal struct Block<T> where T : unmanaged
{
    internal Count Strong;
    internal Count Weak;
    internal bool Cross;
    internal T Value;

    // The retained control block has a stable native address.
    internal unsafe static Block<T>* Create(T value, bool cross)
    {
        var block = Allocation.Create<Block<T>>(1);
        block->Strong.Initialize();
        block->Weak.Initialize();
        block->Cross = cross;
        block->Value = value;
        return block;
    }

    // The retained control block has a stable native address.
    internal unsafe static void DropWeak(Block<T>* block)
    {
        if (block != null && block->Weak.Last(block->Cross)) Allocation.Free(block);
    }
}
