# A pattern that is known while building: its steps are computed at compile time and stand in static memory.
from std.builtin.globals import global_constant

struct Step(ImplicitlyCopyable, TrivialRegisterPassable):
    var kind: UInt32
    var first: UInt32
    var second: UInt32
    def __init__(out self, kind: UInt32, first: UInt32, second: UInt32):
        self.kind = kind
        self.first = first
        self.second = second

def compiled(text: String) -> List[Step]:
    var steps = List[Step]()
    var before: UInt32 = 0
    for byte in text.as_bytes():
        if byte == UInt8(ord("+")):
            steps.append(Step(2, before, UInt32(len(steps) - 1)))
        else:
            steps.append(Step(1, UInt32(byte), 0))
            before = UInt32(byte)
    steps.append(Step(0, 0, 0))
    return steps^

def fixed[text: StaticString, count: Int]() -> Array[Step, count]:
    var steps = compiled(String(text))
    var result = Array[Step, count](fill=Step(0, 0, 0))
    for i in range(count):
        result[i] = steps[i]
    return result^

struct Pattern(ImplicitlyCopyable, TrivialRegisterPassable):
    var steps: Pointer[Step, ImmStaticOrigin]
    var count: Int
    def __init__(out self, steps: Pointer[Step, ImmStaticOrigin], count: Int):
        self.steps = steps
        self.count = count

comptime count_1 = len(compiled(String("ab+c")))
comptime steps_1 = fixed["ab+c", count_1]()

@inline(.never)
def literal_1() -> Pattern:
    ref table = global_constant[steps_1]()
    return Pattern(Pointer(to=table[0]), count_1)

@inline(.never)
def sum(p: Pattern) -> UInt32:
    var total: UInt32 = 0
    for i in range(p.count):
        total += p.steps.unsafe_offset(i)[].kind * 100 + p.steps.unsafe_offset(i)[].first
    return total

def main():
    var a = literal_1()
    var b = literal_1()
    print(a.count, sum(a), Int(a.steps) == Int(b.steps))
    var c = compiled(String("ab+c"))
    print(len(c))
