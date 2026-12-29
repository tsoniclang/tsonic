comptime F = def(Int) thin -> Int
def ping(n: Int) -> Int:
    if n == 0: return 0
    return go(pong, n - 1)
def pong(n: Int) -> Int:
    if n == 0: return 1
    return go(ping, n - 1)
def go(f: F, n: Int) -> Int: return f(n)
def main():
    print(go(ping, 5))
