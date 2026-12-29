# The same functions as somebody would write them in Mojo.


def sieve(limit: UInt32) -> UInt32:
    var marked = List[Bool]()
    for _ in range(limit):
        marked.append(False)
    var found: UInt32 = 0
    for i in range(2, Int(limit)):
        if marked[i]:
            continue
        found += 1
        for j in range(i + i, Int(limit), i):
            marked[j] = True
    return found


def square(size: Int, first: Float64) -> List[List[Float64]]:
    var rows = List[List[Float64]]()
    for i in range(size):
        var row = List[Float64]()
        for j in range(size):
            row.append(first + Float64(i * j % 7))
        rows.append(row^)
    return rows^


def matrix(count: UInt32) -> Float64:
    var size = Int(count)
    var left = square(size, 1.0)
    var right = square(size, 2.0)
    var sum = 0.0
    for i in range(size):
        for j in range(size):
            var cell = 0.0
            for k in range(size):
                cell += left[i][k] * right[k][j]
            sum += cell
    return sum


def sift(mut rows: List[UInt32], first: Int, count: Int):
    var at = first
    while True:
        var child = at * 2 + 1
        if child >= count:
            return
        if child + 1 < count and rows[child + 1] > rows[child]:
            child += 1
        if rows[at] >= rows[child]:
            return
        rows.swap_elements(at, child)
        at = child


def sorted(count: UInt32) -> UInt32:
    var rows = List[UInt32]()
    for i in range(count):
        rows.append(i * 7919 % 100_003)
    var size = Int(count)
    for at in range(size // 2, 0, -1):
        sift(rows, at - 1, size)
    for last in range(size - 1, 0, -1):
        rows.swap_elements(0, last)
        sift(rows, 0, last)
    return rows[size // 3]


struct Point(ImplicitlyCopyable):
    var x: Float64
    var y: Float64

    def __init__(out self, x: Float64, y: Float64):
        self.x = x
        self.y = y

    def size(self) -> Float64:
        return self.x * self.x + self.y * self.y


def points(count: Int32) -> Float64:
    var rows = List[Point]()
    for i in range(count):
        rows.append(Point(Float64(i % 10), 0.5))
    for ref row in rows:
        row.y += row.x
    var sum = 0.0
    for row in rows:
        sum += row.size()
    return sum


def words(count: Int32, name: String) -> Int32:
    var rows = List[String]()
    for i in range(count):
        rows.append(String(name, " ", i))
    var found: Int32 = 0
    for row in rows:
        if row != name:
            found += 1
    return found


def counted(count: Int32) -> Int32:
    var seen = Dict[Int32, Int32]()
    for i in range(count):
        var key = i % 1009
        seen[key] = seen.get(key, 0) + 1
    return seen.get(5, 0)
