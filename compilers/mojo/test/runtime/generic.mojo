# One generic struct ends, reads and copies values of every kind of type argument.
from std.sys import exit
from std.memory import ArcPointer
from tsonic_runtime.end import Planned, Raised, ReadOf, copyany, end, endworks, lendany, raised
from tsonic_runtime.fault import Failure


def check(ok: Bool, what: String):
    if not ok:
        print("wrong:", what)
        exit(1)


comptime Trace = ArcPointer[List[Int]]


struct File(Planned, not Deinitable else "not ended"):
    var trace: Trace
    var id: Int

    def __init__(out self, trace: Trace, id: Int):
        self.trace = trace
        self.id = id

    @staticmethod
    def works() -> Bool:
        return True

    def release[E: Raised](deinit self) raises E:
        self.trace[].append(self.id)


struct Link(Planned, not Deinitable else "not ended"):
    var trace: Trace
    var id: Int

    def __init__(out self, trace: Trace, id: Int):
        self.trace = trace
        self.id = id

    @staticmethod
    def works() -> Bool:
        return True

    def release[E: Raised](deinit self) raises E:
        self.trace[].append(self.id)
        if self.id < 0:
            raise raised[E](Failure("link " + String(self.id), "here"))


struct Pair[A: Movable, B: Movable](Planned, not Deinitable else "not ended"):
    var a: Self.A
    var b: Self.B

    def __init__(out self, var a: Self.A, var b: Self.B):
        self.a = a^
        self.b = b^

    @staticmethod
    def works() -> Bool:
        return endworks[Self.A]() or endworks[Self.B]()

    def first(self) -> ReadOf[Self.A, origin_of(self.a)]:
        return lendany(self.a)

    def copy(self) -> Self.A where conforms_to(Self.A, Copyable):
        return copyany[Self.A](self.first())

    def replace[E: Raised = Never](mut self, var a: Self.A) raises E:
        swap(self.a, a)
        end[E](a^)

    def release[E: Raised](deinit self) raises E:
        var pending: Optional[E] = None
        try:
            end[E](self.b^)
        except error:
            pending = error^
        try:
            end[E](self.a^)
        except error:
            pending = error^
        if pending:
            raise pending.take()


def total(trace: Trace):
    var numbers = Pair(UInt32(1), String("x"))
    numbers.replace(UInt32(2))
    check(numbers.first() == 2 and numbers.copy() == 2, "a number")
    numbers^.release[Never]()
    check(not endworks[Pair[UInt32, List[String]]](), "no work")
    check(endworks[Pair[UInt32, List[Optional[File]]]](), "work in a list")
    var texts = Pair(String("text"), Optional(File(trace, 1)))
    check(texts.first() == StringSpan("text") and texts.copy() == "text", "a text")
    texts^.release[Never]()
    var files = List[File]()
    files.append(File(trace, 2))
    files.append(File(trace, 3))
    Pair(files^, File(trace, 4)).release[Never]()
    check(trace[] == [1, 4, 3, 2], "the order of the ends")
    trace[].clear()


def main():
    var trace = Trace(List[Int]())
    total(trace)
    try:
        Pair(Link(trace, -1), Pair(Link(trace, -2), Optional(Link(trace, 3)))).release[Failure]()
        check(False, "an end that fails")
    except error:
        check(error.text == "link -1", "the last error")
    check(trace[] == [3, -2, -1], "all ends after a failing one")
    print("ok")
