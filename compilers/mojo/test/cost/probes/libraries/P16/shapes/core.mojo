"""Module text."""
def each[T: Copyable, //, N: Int](items: List[T], mut count: Int, var last: T) where conforms_to(T, Deinitable):
    """Counts.

    Args:
        items: The items.
        count: The count.
        last: The last.
    """
    count += len(items) * N
struct Buf(Movable):
    """A buffer."""
    var data: List[UInt8]
    """The bytes."""
    def __init__(out self, n: Int): self.data = List[UInt8](length=n, fill=0)
    def slot(mut self, i: Int) raises -> ref[self.data[0]] UInt8: return self.data[i]
    def view(self) -> Span[UInt8, origin_of(self.data)]: return Span[UInt8, origin_of(self.data)](unsafe_ptr=self.data.unsafe_ptr().unsafe_origin_cast[origin_of(self.data)](), length=len(self.data))
    @staticmethod
    def make() -> Self: return Self(3)
struct Lock(Movable, not Deinitable):
    def __init__(out self): pass
    def close(deinit self) raises: pass
def pick(x: Int32) -> String: return "int32"
def pick(x: Int64) -> String: return "int64"
def pick(x: Float64) -> String: return "float64"
def pick[T: Writable](x: T) -> String: return "any"
def twice(f: def(Int) thin -> Int, x: Int) -> Int: return f(f(x))
def run[F: def(Int) raises -> Int](f: F) raises -> Int: return f(1)
def first(ref a: List[Int], ref b: List[Int]) -> ref[a, b] List[Int]: return a
@deprecated("old")
def old(): pass
