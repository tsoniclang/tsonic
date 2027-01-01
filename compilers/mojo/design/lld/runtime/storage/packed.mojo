# Only plain fields may be stored below their natural alignment. Offsets are in bytes.
# Keep the original field extent, including padding, in units with the selected alignment. The two identity arguments keep distinct field representations separate.
struct Packed[T: Movable, alignment: Int, high: Int, low: Int](Copyable, Movable):
    comptime Unit = Scalar[_unit[Self.alignment]]
    comptime extent = size_of[Self.T]()
    comptime count = Self.extent // Self.alignment
    var data: Array[Self.Unit, Self.count]

    def __init__(out self, value: Self.T):
        """Initialize all storage before writing the selected leaves of the value in layout order."""
        ...

    def put[V: AnyType](mut self, at: Int, value: V):
        """Overwrite only the bytes of V at a verified offset within this field."""
        ...

def packedload[S: AnyType, //, T: Movable](field: S, at: Int) -> T:
    """Reconstruct the selected plain T from its bytes without creating a misaligned loan."""
    ...

def packedat[S: AnyType, O: Origin, //, T: AnyType](ref[O] field: S, at: Int) -> ref[O] T:
    """Project a reference only when the address meets the alignment of T. Retain the origin and access of the containing field."""
    ...

def packedfield[T: AnyType, i: Int](at: Int) -> Int:
    """Add the reflected offset of the selected field to its enclosing byte offset."""
    ...

def packedelement[T: AnyType](at: Int, index: Int) -> Int:
    """Add the selected element index times its native stride to the enclosing byte offset."""
    ...
