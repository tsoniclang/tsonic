# sizes: own union with a tag against Variant and Optional
from std.sys import size_of
from std.utils import Variant
struct Un(Movable):
    var tag: UInt8
    var words: Array[UInt64, 3]
    def __init__(out self): self.tag = 0; self.words = Array[UInt64, 3](fill=0)
def main():
    print("Variant[String, Int32]", size_of[Variant[String, Int32]](), "own", size_of[Un](), "Optional[String]", size_of[Optional[String]](), "Optional[Int32]", size_of[Optional[Int32]](), "Optional[Bool]", size_of[Optional[Bool]](), "List", size_of[List[Int32]]())
