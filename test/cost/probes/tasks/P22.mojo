# a token for each wait: a second wake for an earlier wait of the same live task is stale, as is a wake after a close
@fieldwise_init
struct Token(ImplicitlyCopyable, Movable):
    var slot: UInt32
    var turn: UInt64
struct Place(Movable):
    var turn: UInt64     # goes up at each wait and at the end; odd while the task waits
    def __init__(out self): self.turn = 0
    def wait(mut self, slot: UInt32) -> Token: self.turn += 1; return Token(slot, self.turn)
    def take(mut self, t: Token) -> Bool:   # exactly one wake of a wait gets True
        if self.turn != t.turn or self.turn % 2 == 0: return False
        self.turn += 1
        return True
    def close(mut self): self.turn += 1 + self.turn % 2 * 0
def main():
    var p = Place()
    var first = p.wait(0)
    print("first wake", p.take(first), "same wake again", p.take(first))
    var second = p.wait(0)
    print("old wake while it waits again", p.take(first), "right wake", p.take(second))
    var third = p.wait(0)
    p.close()
    print("wake after close", p.take(third))
