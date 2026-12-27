from std.memory.alloc import unsafe_alloc
def main():
    var p = unsafe_alloc[Int](100)
    p.unsafe_write(3)
    print(p[])
