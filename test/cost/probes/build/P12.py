# writes a program with n functions: closed instances (kind c) or one generic body with n closed uses (kind g)
import sys
kind,n=sys.argv[1],int(sys.argv[2]); out=[]
body='''    var i: UInt32 = 0
    var total: Int64 = 0
    while i < UInt32(len(items)):
        if items.unsafe_get(Int(i)).key == key:
            total += Int64(items.unsafe_get(Int(i)).weight)
        elif items.unsafe_get(Int(i)).weight > 100:
            total -= 1
        else:
            total ^= Int64(i)
        i += 1
    if total == -99: raise Failure("no")
    return total
'''
out.append('''struct Failure(Movable, Copyable):
    var text: String
    def __init__(out self, var text: String): self.text = text^
''')
if kind=='c':
    for k in range(n):
        out.append(f'''struct Pair{k}(Movable, Copyable):
    var key: Int32
    var weight: Int32
    var tag{k}: Int64
    def __init__(out self, key: Int32, weight: Int32): self.key = key; self.weight = weight; self.tag{k} = {k}
@inline(.never)
def find{k}(items: List[Pair{k}], key: Int32) raises Failure -> Int64:
'''+body)
else:
    out.append('''struct Pair[k: Int](Movable, Copyable):
    var key: Int32
    var weight: Int32
    var tag: Int64
    def __init__(out self, key: Int32, weight: Int32): self.key = key; self.weight = weight; self.tag = Int64(Self.k)
@inline(.never)
def find[k: Int](items: List[Pair[k]], key: Int32) raises Failure -> Int64:
'''+body)
out.append('def main():\n    var s: Int64 = 0\n    try:')
for k in range(n):
    t = f'Pair{k}' if kind=='c' else f'Pair[{k}]'
    f = f'find{k}' if kind=='c' else 'find'
    out.append(f'        var l{k} = List[{t}](); l{k}.append({t}(1, {k})); s += {f}(l{k}, 1)')
out.append('    except e: print(e.text)\n    print(s)')
print('\n'.join(out))
