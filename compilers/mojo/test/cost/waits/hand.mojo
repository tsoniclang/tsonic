# The same as somebody would write it in Mojo: a struct with the state of the sequence, and one block for each task.
from std.memory import OwnedPointer


struct Numbers(Movable):
    var count: Int32
    var i: Int32

    def __init__(out self, count: Int32):
        self.count = count
        self.i = 0

    # A sequence can leave its function, and then its code is not known where it is asked.
    @no_inline
    def next(mut self) -> Optional[Int32]:
        while self.i < self.count:
            var item = self.i
            self.i += 1
            if item % 3 != 0:
                return item
        return None


def items(count: Int32) -> Int64:
    var rows = OwnedPointer(Numbers(count))
    var sum: Int64 = 0
    while True:
        var item = rows[].next()
        if item is None:
            return sum
        sum += Int64(item.value())


struct Frame(Movable):
    """What a task needs: where it goes on, what it waits for, and its result."""
    var state: Int
    var inner: Optional[OwnedPointer[Int32]]
    var result: Optional[Int32]

    def __init__(out self):
        self.state = 0
        self.inner = None
        self.result = None


def task[depth: Int](value: Int32) -> OwnedPointer[Frame]:
    var frame = OwnedPointer(Frame())
    comptime if depth == 1:
        frame[].result = value % 7
    else:
        var inner = task[depth - 1](value)
        frame[].result = inner[].result.value() + 1
    frame[].state = 1
    return frame^


def nested(count: Int32) -> Int32:
    var outer = OwnedPointer(Frame())
    var sum: Int32 = 0
    for i in range(count):
        sum = sum % 1000 + task[5](i)[].result.value()
    outer[].result = sum
    return sum


def consume(var rows: Numbers) -> Int64:
    var total: Int64 = 0
    while True:
        var item = rows.next()
        if item is None:
            return total
        total += Int64(item.value())


def asyncReady(count: Int32) -> Int64:
    return consume(Numbers(count))


struct Periodic(Movable):
    """Pause in the producer before filtering, or in the body after filtering."""

    var rows: Numbers
    var producer: Bool
    var pending: Optional[Int32]
    var total: Int64

    def __init__(out self, count: Int32, producer: Bool):
        self.rows = Numbers(count)
        self.producer = producer
        self.pending = None
        self.total = 0

    @no_inline
    def advance(mut self) -> Bool:
        if self.pending:
            var resumed = self.pending.take()
            if resumed % 3 != 0:
                self.total += Int64(resumed)
        while self.rows.i < self.rows.count:
            var value: Int32
            if self.producer:
                value = self.rows.i
                self.rows.i += 1
            else:
                var item = self.rows.next()
                if item is None:
                    return False
                value = item.value()
            if value & 1023 == 0:
                self.pending = value
                return True
            if value % 3 != 0:
                self.total += Int64(value)
        return False

    def result(self) -> Int64:
        return self.total


struct Through:
    var inner: Numbers

    def __init__(out self, count: Int32):
        self.inner = Numbers(count)

    def next(mut self) -> Optional[Int32]:
        return self.inner.next()


def delegated(count: Int32) -> Int64:
    var rows = Through(count)
    var total: Int64 = 0
    while True:
        var item = rows.next()
        if item is None:
            return total
        total += Int64(item.value())


struct Branch:
    # The start of each right branch is the end of the preceding leaf.
    var rights: List[Int32]
    var leaf: Numbers

    def __init__(out self, count: Int32):
        self.rights = List[Int32]()
        self.leaf = Numbers(0)
        self.descend(count)

    def descend(mut self, var high: Int32):
        var low = self.leaf.i
        while high - low > 64:
            self.rights.append(high)
            high = low + ((high - low) >> 1)
        self.leaf.count = high

    def next(mut self) -> Optional[Int32]:
        while True:
            var item = self.leaf.next()
            if item is not None or not self.rights:
                return item
            var high = self.rights.pop()
            self.descend(high)


def tree(count: Int32) -> Int64:
    var rows = Branch(count)
    var total: Int64 = 0
    while True:
        var item = rows.next()
        if item is None:
            return total
        total += Int64(item.value())


def passed(count: Int32) -> Int64:
    return consume(Numbers(count))


struct Holder(Movable):
    var items: Numbers

    def __init__(out self, var items: Numbers):
        self.items = items^

    def take(deinit self) -> Numbers:
        return self.items^


def stored(count: Int32) -> Int64:
    var holder = Holder(Numbers(count))
    return consume(holder^.take())


def repeated(count: Int32) -> Int64:
    var rows = Numbers(count)
    var total: Int64 = 0
    while True:
        var item = rows.next()
        if item is None or item.value() > (count >> 1):
            break
        total += Int64(item.value())
    return total + consume(Numbers(count))
