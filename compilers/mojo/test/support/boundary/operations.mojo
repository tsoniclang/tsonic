# The joined harness runs a single boundary case at a time, including its repeated calls.
from std.ffi import _Global
from std.os import abort


def _emptyCount() -> Optional[List[Int32]]:
    return None


comptime _Count = _Global["tsonic.test.boundary.count", _emptyCount]


def record(n: Int32):
    try:
        ref count = _Count.get_or_create_ptr()[]
        if not count:
            count = List[Int32]()
        count.value().append(n)
    except error:
        abort(String(error))


def notes() -> List[Int32]:
    try:
        ref count = _Count.get_or_create_ptr()[]
        if count:
            return count.take()
        return List[Int32]()
    except error:
        abort(String(error))


def drain() -> Int32:
    var n: Int32 = 0
    for value in notes():
        n += value
    return n


def failClose() raises:
    record(1)
    raise Error("close")


def magnitude(n: Int32) -> Int32:
    return abs(n)


def truth(flag: Bool) -> Bool:
    return flag


@fieldwise_init
struct B(ImplicitlyCopyable, Movable):
    var n: Int32

    def value(self) -> Int32:
        return self.n


def size(path: String) -> Int32:
    var length: Int32 = 0
    for byte in path.as_bytes():
        if byte < 0x80 or byte >= 0xC0:
            length += 1
        if byte >= 0xF0:
            length += 1
    return length


def paths(values: Span[String, _]) -> String:
    var output = String()
    for i in range(len(values)):
        if i:
            output += "/"
        output += values[i]
    return output^


def mode(value: String) -> Int32:
    return 1 if value == "r" else 2


def stop() raises -> Never:
    raise Error("stop")


def same[T: Movable, //](var value: T) -> T:
    return value^


def first[T: AnyType, //](value: Int32, other: T) -> Int32:
    return value


def read(value: Bool) -> Bool:
    return value


@fieldwise_init
struct Cell(ImplicitlyCopyable, Movable):
    var n: Int32

    def __init__(out self):
        self.n = 0

    def get(self) -> Int32:
        return self.n

    def echo[T: Movable, //](self, var value: T) -> T:
        return value^


from std.memory import ArcPointer


struct Stats(ImplicitlyCopyable, Movable, Identifiable):
    var path: ArcPointer[String]

    def __init__(out self, path: String):
        self.path = ArcPointer(path)

    def __is__(self, other: Self) -> Bool:
        return self.path is other.path

    def size(self) -> Float64:
        return Float64(size(self.path[]))

    def time(self, zone: String) -> Float64:
        return Float64(size(zone))


@fieldwise_init
struct Point(ImplicitlyCopyable, Movable):
    var x: Int32
    var y: Optional[String]


def point(x: Int32) -> Point:
    return Point(x, None)


struct Port(ImplicitlyCopyable, Movable):
    var address: Int64

    def __init__(out self, address: Int64 = 0):
        self.address = address

    def raw(self, offset: Int32) -> Int64:
        return self.address + Int64(offset)


struct Left(ImplicitlyCopyable, Movable):
    var value: Int32

    def __init__(out self):
        self.value = 2


struct Right(ImplicitlyCopyable, Movable):
    var value: Int32

    def __init__(out self):
        self.value = 3


def add(left: Left, right: Right) -> Int32:
    return left.value + right.value


struct Conn(Movable):
    var active: Bool

    def __init__(out self):
        self.active = True

    def go(self):
        record(1)

    def close(deinit self):
        record(10)


struct Deque[T: Movable & Deinitable](Movable):
    var items: List[Self.T]

    def __init__(out self):
        self.items = []

    def count(self) -> UInt32:
        return UInt32(len(self.items))

    def push(mut self, var value: Self.T):
        self.items.append(value^)

    def pop(mut self) -> Optional[Self.T]:
        return self.items.pop() if len(self.items) else None


struct It[T: Movable & Deinitable](Movable):
    var label: String

    def __init__(out self):
        self.label = "empty"

    def name(self) -> ref[self] String:
        return self.label

    def next(mut self) -> Optional[Self.T]:
        return None
