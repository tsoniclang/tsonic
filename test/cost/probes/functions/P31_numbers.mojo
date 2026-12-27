from std.time import perf_counter_ns
struct Env(ImplicitlyCopyable):
    var n: Int
    def __init__(out self, n: Int): self.n = n
struct Fn(ImplicitlyCopyable):
    var code: UInt32
    var at: Pointer[NoneType, MutUntrackedOrigin]
    def __init__(out self, code: UInt32, ref env: Env):
        self.code = code
        self.at = Pointer(to=env).unsafe_mut_cast[True]().unsafe_bitcast[NoneType]().unsafe_origin_cast[MutUntrackedOrigin]()
def call_1(f: Fn, x: Int) -> Int:
    if f.code == 1: return ping_1(f.at.unsafe_bitcast[Env]()[], x)
    elif f.code == 2: return pong_1(f.at.unsafe_bitcast[Env]()[], x)
    elif f.code == 3: return add_1(f.at.unsafe_bitcast[Env]()[], x)
    elif f.code == 4: return add_2(f.at.unsafe_bitcast[Env]()[], x)
    else: return add_3(f.at.unsafe_bitcast[Env]()[], x)
def ping_1(env: Env, x: Int) -> Int: return x + ping(env.n - 1)
def pong_1(env: Env, x: Int) -> Int: return x + pong(env.n - 1)
@no_inline
def add_1(env: Env, x: Int) -> Int: return x + env.n
@no_inline
def add_2(env: Env, x: Int) -> Int: return x * env.n
@no_inline
def add_3(env: Env, x: Int) -> Int: return x ^ env.n
def apply(f: Fn, x: Int) -> Int: return call_1(f, x)
def ping(n: Int) -> Int:
    if n <= 0: return 0
    var e = Env(n)
    return apply(Fn(2, e), 1)
def pong(n: Int) -> Int:
    if n <= 0: return 1
    var e = Env(n)
    return apply(Fn(1, e), 1)
def direct(f: def(Env, Int) thin -> Int, env: Env, x: Int) -> Int: return f(env, x)
def main():
    print(ping(5))
    var e = Env(3)
    var fs = [Fn(3, e), Fn(4, e), Fn(5, e)]
    var ps = [add_1, add_2, add_3]
    for _ in range(3):
        var t = perf_counter_ns(); var s = 1
        for i in range(100000000): s = call_1(fs.unsafe_get(i % 3), s)
        var a = perf_counter_ns() - t
        t = perf_counter_ns(); var z = 1
        for i in range(100000000): z = ps.unsafe_get(i % 3)(e, z)
        print(s == z, "numbers", Float64(a) / 1e8, "addresses", Float64(perf_counter_ns() - t) / 1e8)
