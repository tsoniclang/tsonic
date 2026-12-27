from std.ffi import external_call
from std.memory.alloc import unsafe_alloc
def main() raises:
    var before: Int = external_call["tsonic_blocks", Int]()
    var l = List[Int](); 
    for i in range(100): l.append(i)
    var s = String("abcdefghijklmnopqrstuvwxyz0123456789") * 3
    print("held", external_call["tsonic_blocks", Int]() - before, len(l), s.byte_length())
    _ = l^; _ = s^
    print("after", external_call["tsonic_blocks", Int]() - before)
    var p = unsafe_alloc[Int](100); p.unsafe_write(3)
    print("lost", external_call["tsonic_blocks", Int]() - before, p[])
