from .marks import marked


def delay(ms: UInt32) -> UInt32:
    return ms


def label(text: String, fails: Bool) raises -> String:
    if fails:
        raise Error("no ", text)
    return marked(text)


struct Counts(Defaultable, Movable):
    var of: Dict[String, UInt32]

    def __init__(out self):
        self.of = {}


def count(mut counts: Counts, label: String) -> UInt32:
    var result = counts.of.get(label, 0) + 1
    counts.of[label] = result
    return result


def twice(mut counts: Counts, label: String) raises -> UInt32:
    if label == "":
        raise Error("no label")
    _ = count(counts, label)
    return count(counts, label)


def mark(text: String):
    print(text)


def parse(text: String) raises -> Int32:
    return Int32(atol(text))


def last[T: Movable & Deinitable, //](values: List[T]) -> ref[values[0]] T:
    return values[len(values) - 1]


# The struct of a state is `Defaultable`, and any other struct can be too.
struct Meter(Defaultable, Movable):
    var sum: UInt32

    def __init__(out self):
        self.sum = 0

    def __init__(out self, start: UInt32):
        self.sum = start

    def __deinit__(deinit self):
        print("end of", self.sum)

    def add(mut self, step: UInt32) raises:
        if step == 0:
            raise Error("a step of nothing")
        self.sum += step

    def total(self) -> UInt32:
        return self.sum

    @staticmethod
    def largest() -> UInt32:
        return UInt32.max


def reset(mut meter: Meter):
    meter.sum = 0


def counted(mut counts: Counts, mut meter: Meter, label: String):
    counts.of[label] = counts.of.get(label, 0) + 1
    meter.sum += counts.of.get(label, 0)


def change(buffer: Span[UInt8, MutUnsafeAnyOrigin]):
    buffer[1] = 9
