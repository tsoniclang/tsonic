struct Writer(Movable):
    var output: String

    def __init__(out self):
        self.output = ""

    def put(mut self, piece: String):
        self.output += piece


def localText(count: Int32, piece: String) -> UInt32:
    var output = String("")
    for _ in range(count):
        output += piece
    return UInt32(output.byte_length())


def fieldText(count: Int32, piece: String) -> UInt32:
    var writer = Writer()
    for _ in range(count):
        writer.put(piece)
    return UInt32(writer.output.byte_length())
