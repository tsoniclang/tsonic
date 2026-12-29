from std.memory import ArcPointer
from std.utils import Variant
from tsonic_runtime.fault import Failure


trait Change:
    def next(self, n: Int32) -> Int32:
        ...


@fieldwise_init
struct Mix(Change):
    var seed: Int32

    def next(self, n: Int32) -> Int32:
        return ((n * 33) ^ self.seed) & 8191


@fieldwise_init
struct Shift(Change):
    var seed: Int32

    def next(self, n: Int32) -> Int32:
        return (n * 17 + self.seed) & 8191


def repeat[C: Change](count: Int32, change: C) -> Int32:
    var n: Int32 = 1
    for _ in range(count):
        n = change.next(n)
    return n


def methods(count: Int32, seed: Int32) -> Int32:
    if (seed & 1) != 0:
        return repeat(count, Mix(seed))
    return repeat(count, Shift(seed))


def fold[F: def(Int32) -> Int32](count: Int32, change: F) -> Int32:
    var n: Int32 = 1
    for _ in range(count):
        n = change(n)
    return n


def captures(count: Int32, seed: Int32) -> Int32:
    def mix(n: Int32) {seed} -> Int32:
        return ((n * 33) ^ seed) & 8191

    return fold(count, mix)


def joined(count: Int32, name: String) -> UInt32:
    var parts = List[String]()
    for _ in range(count):
        parts.append(name)
    return UInt32(String(", ").join(parts).byte_length())


def cuts(count: UInt32, name: String) -> UInt32:
    var lines: List[String] = [String("{", name, "}"), String("title: {", name, " again}!"), "{}", "empty"]
    var size: UInt32 = 0
    for i in range(count):
        ref line = lines[i & 3]
        var start = line.find("{")
        var end = line.find("}")
        if start and end:
            var part = String(line[byte = start.value():end.value()])
            size += UInt32(part.byte_length())
    return size


@fieldwise_init
struct Mark(ImplicitlyCopyable):
    var text: String
    var offset: Int


def locate(text: String, part: String) -> Optional[Mark]:
    var offset = text.find(part)
    if offset:
        return Mark(text, offset.value())
    return None


def largeCut(count: Int32, text: String) raises Failure -> UInt32:
    var size: UInt32 = 0
    for _ in range(count):
        var start = locate(text, "{")
        var end = locate(text, "}")
        if start and end:
            ref left = start.value()
            ref right = end.value()
            if left.text != text or right.text != text:
                raise Failure("Position belongs to another text", "hand.mojo")
            if left.offset > right.offset:
                raise Failure("Reversed positions", "hand.mojo")
            var part = String(text[byte = left.offset:right.offset])
            size += UInt32(part.byte_length())
    return size


# A second measurement with byte offsets alone omits the two retained texts.
def offsets(count: Int32, text: String) -> UInt32:
    var size: UInt32 = 0
    for _ in range(count):
        var start = text.find("{")
        var end = text.find("}")
        if start and end:
            var part = String(text[byte = start.value():end.value()])
            size += UInt32(part.byte_length())
    return size


def compared(count: UInt32, name: String) -> Int32:
    var lines: List[String] = [name, name + ".", "a name of great length", "after"]
    var total: Int32 = 0
    for i in range(count):
        ref line = lines[i & 3]
        if line != name:
            total += Int32(-1 if line < name else 1)
    return total


def spelling(count: Int32) -> UInt32:
    var size: UInt32 = 0
    for i in range(count):
        size += UInt32(String(i).byte_length())
    return size


@fieldwise_init
struct Row(ImplicitlyCopyable):
    var key: Int32
    var amount: Int32


def records(count: Int32) -> Int32:
    var rows = List[Row]()
    for i in range(count):
        rows.append(Row(i & 31, i & 127))
    var total: Int32 = 0
    for row in rows:
        if row.key < 10:
            total += row.amount
    return total


def countedWords(count: UInt32, name: String) -> Int32:
    var keys = List[String]()
    for i in range(1009):
        keys.append(String(name, " ", i))
    var seen = Dict[String, Int32]()
    for i in range(count):
        ref key = keys[i % 1009]
        seen[key] = seen.get(key, 0) + 1
    return seen.get(keys[5], 0)


def removals(count: Int32) -> Int32:
    var rows = Dict[Int32, Int32]()
    for i in range(count):
        rows[i] = i & 127
    var total: Int32 = 0
    for i in range(Int32(0), count, Int32(2)):
        total += rows.pop(i, 0)
    return total + Int32(len(rows))


comptime Choice = Variant[Int32, Bool]


def arm(i: Int32) -> Choice:
    return Choice(True) if (i & 3) == 0 else Choice(i & 15)


def choices(count: Int32) -> Int32:
    var total: Int32 = 0
    for i in range(count):
        var item = arm(i)
        total += item[Int32] if item.isa[Int32]() else Int32(1)
    return total


def maybe(i: Int32) -> Optional[Int32]:
    if (i & 3) == 0:
        return None
    return i & 15


def optional(count: Int32) -> Int32:
    var total: Int32 = 0
    for i in range(count):
        var item = maybe(i)
        total += item.value() if item else Int32(1)
    return total


def checked(i: Int32) raises -> Int32:
    if (i & 7) == 0:
        raise Error("bad")
    return i & 3


def caught(count: Int32) -> Int32:
    var total: Int32 = 0
    for i in range(count):
        try:
            total += checked(i)
        except error:
            total += Int32(String(error).byte_length())
    return total


def read(var item: ArcPointer[Int32]) -> Int32:
    return item[]


def owners(count: Int32, seed: Int32) -> Int32:
    var items: List[ArcPointer[Int32]] = [ArcPointer(seed), ArcPointer(seed + 2)]
    var total: Int32 = 0
    for _ in range(count):
        total += read(items[(total >> 3) & 1].copy())
    return total


def labelledBreak(count: Int32, seed: Int32) -> Int32:
    var items: List[ArcPointer[Int32]] = [ArcPointer(seed), ArcPointer(seed + 2)]
    var total: Int32 = 0
    for i in range(count):
        var stop = (i + seed) & 15
        var leave = False
        for r in range(Int32(3)):
            var part = items[(total >> 3) & 1].copy()
            for c in range(Int32(4)):
                total += (part[] + c) & 15
                if r * 4 + c == stop:
                    leave = True
                    break
            if leave:
                break
            total += r
    return total
