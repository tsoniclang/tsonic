# does the exact typed variable choose between overloads that a call would find ambiguous or choose otherwise
def pick(x: Int32) -> String: return "int32"
def pick[T: AnyType](x: T) -> String: return "any"
def take(var x: String) -> String: return "var"
def take(x: String, y: Int = 3) -> String: return "default"
def main():
    var exact: def(Int32) thin -> String = pick
    var generic: def(Int32) thin -> String = pick[Int32]
    print(exact(Int32(1)), generic(Int32(1)), pick(Int32(1)))
