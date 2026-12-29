# n functions over shared types, each with calls that can fail and an owner to release
import sys
n=int(sys.argv[1])
print('''struct Failure(Movable, Copyable):
    var text: String
    def __init__(out self, var text: String): self.text = text^
struct Tx(Movable, not Deinitable):
    var id: Int32
    def __init__(out self, id: Int32): self.id = id
    def release(deinit self): pass
def f0(items: List[Int32], x: Int32) raises Failure -> Int32: return x''')
for k in range(1,n):
    print(f'''def f{k}(items: List[Int32], x: Int32) raises Failure -> Int32:
    var tx = Tx(x)
    var total: Int32 = {k}
    var i: UInt32 = 0
    try:
        while i < UInt32(len(items)):
            if items.unsafe_get(Int(i)) == x:
                total += f{k//2}(items, x + 1)
            else:
                total ^= items.unsafe_get(Int(i))
            i += 1
    except failure:
        tx^.release()
        raise failure^
    tx^.release()
    return total''')
print(f'''def main():
    var l: List[Int32] = [1, 2, 3]
    try:
        var s: Int32 = 0''')
for k in range(n//2,n): print(f'        s += f{k}(l, 9)')
print('        print(s)\n    except e: print(e.text)')
