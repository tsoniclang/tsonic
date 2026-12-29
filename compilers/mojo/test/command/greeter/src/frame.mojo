struct Counts(Defaultable, Movable):
    var framed: UInt32

    def __init__(out self):
        self.framed = 0


def framed(mut counts: Counts, text: String) -> String:
    counts.framed += 1
    return "<" + text + "> " + String(counts.framed)
