# a class with identity that contains itself: the field is a box; an owner in a union; a slot that is always one block
from std.memory import MaybeUninit
from std.memory.alloc import unsafe_alloc
struct Box[T: Movable](Movable, not Deinitable):
    var at: Pointer[Self.T, MutUnsafeUntrackedOrigin]
    @inline(.always)
    def __init__(out self, var value: Self.T): self.at = unsafe_alloc[Self.T](1); self.at.unsafe_write(value^)
    @inline(.always)
    def take(deinit self) -> Self.T:
        var v = self.at.unsafe_take_pointee()
        self.at.unsafe_free()
        return v^
struct Node(Movable, not Deinitable):
    var id: Int32
    var next: Optional[Box[Node]]
    def __init__(out self, id: Int32, var next: Optional[Box[Node]]): self.id = id; self.next = next^
    def release(deinit self): self.next^.deinit_with(drop_node)
def drop_node(var b: Box[Node]): b^.take().release()
def main():
    var n = Node(1, None)
    for i in range(3): n = Node(Int32(i) + 2, Box(n^))
    ref second = n.next.value().at[]
    second.id += 10
    print(n.id, second.id, "bytes", size_of[Node](), size_of[Optional[Box[Node]]]())
    n^.release()
from std.sys import size_of
