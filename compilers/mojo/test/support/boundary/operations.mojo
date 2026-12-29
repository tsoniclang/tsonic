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

    def go(self, mut count: Count):
        record(count, 1)

    def close(deinit self, mut count: Count):
        record(count, 10)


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
