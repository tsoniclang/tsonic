"""Reads the output with the parser of Python, whose expressions have the same grammar, and gives its structure as JSON.
The input is a list of texts. Every binding gets a number in the order of the declarations, so the names themselves are gone."""
import ast, json, re, struct, sys

TOKEN = re.compile(r'"(?:\\.|[^"\\])*"|`([^`]*)`')
INTRINSICS = {"Int32", "Int64", "UInt32", "Float64", "Bool", "String"}
BINARY = {ast.Add: "+", ast.Sub: "-", ast.Mult: "*", ast.Div: "/", ast.FloorDiv: "//", ast.Mod: "%", ast.BitAnd: "&", ast.BitOr: "|",
    ast.BitXor: "^", ast.LShift: "<<", ast.RShift: ">>"}
COMPARE = {ast.Eq: "==", ast.NotEq: "!=", ast.Lt: "<", ast.LtE: "<=", ast.Gt: ">", ast.GtE: ">="}
UNARY = {ast.USub: "-", ast.Not: "not", ast.Invert: "~"}

def hidden(match):
    return match.group(0) if match.group(1) is None else "QQ" + match.group(1).encode().hex()

def python(text):
    """Writes what Mojo adds to Python in another way."""
    lines, functions = [], []
    for line in TOKEN.sub(hidden, text).split("\n"):
        space, rest = re.match(r"( *)(.*)", line).groups()
        rest = re.sub(r"^(var|comptime) ", "", rest)
        rest = re.sub(r"^except (\w+):", r"except E as \1:", rest)
        head = re.match(r"def (\w+)\((.*)\)(?: raises (\w+))?(?: -> (\w+))?:$", rest)
        if head:
            name, inputs, error, result = head.groups()
            rows = [re.match(r"(?:(mut|var) )?(\w+): (\w+)$", row).groups() for row in inputs.split(", ") if row]
            functions.append((rows, error, result))
            rest = "def " + name + "():"
        lines.append(space + rest)
    return "\n".join(lines), functions

class Shape:
    def __init__(self, functions):
        self.functions, self.scopes, self.count = iter(functions), [{}], 0

    def declare(self, name):
        if name in self.scopes[-1]: raise ValueError("declared twice: " + name)
        self.scopes[-1][name] = self.count
        self.count += 1
        return self.count - 1

    def name(self, name):
        for scope in reversed(self.scopes):
            if name in scope: return scope[name]
        if name in INTRINSICS: return name
        raise ValueError("unknown name " + name)

    def expression(self, row):
        go = self.expression
        match row:
            case ast.Name(): return self.name(row.id)
            case ast.Constant(): return self.constant(row.value)
            case ast.UnaryOp():
                if isinstance(row.op, ast.USub) and isinstance(row.operand, ast.Constant) and type(row.operand.value) in (int, float): return self.constant(row.operand.value, True)
                return [UNARY[type(row.op)], go(row.operand)]
            case ast.BinOp(): return [BINARY[type(row.op)], go(row.left), go(row.right)]
            case ast.BoolOp():
                word, made = "and" if isinstance(row.op, ast.And) else "or", go(row.values[0])
                for value in row.values[1:]: made = [word, made, go(value)]
                return made
            case ast.Compare():
                if len(row.ops) != 1: raise ValueError("a chain of comparisons")
                return [COMPARE[type(row.ops[0])], go(row.left), go(row.comparators[0])]
            case ast.IfExp(): return ["choice", go(row.test), go(row.body), go(row.orelse)]
            case ast.Call(): return ["call", go(row.func), [go(item) for item in row.args]]
        raise ValueError("unexpected " + ast.dump(row))

    def constant(self, value, negative=False):
        if isinstance(value, bool) or isinstance(value, str): return {"value": value}
        if isinstance(value, int): return {"integer": str(-value if negative else value)}
        return {"float": struct.pack(">d", -value if negative else value).hex()}

    def block(self, rows, name=None):
        self.scopes.append({})
        number = None if name is None else self.declare(name)
        made = [self.statement(row) for row in rows if not isinstance(row, ast.Pass)]
        self.scopes.pop()
        return made if name is None else (number, made)

    def statement(self, row):
        go = self.expression
        match row:
            case ast.AnnAssign():
                type_, value = self.name(row.annotation.id), None if row.value is None else go(row.value)
                return ["var", self.declare(row.target.id), type_, value]
            case ast.Assign():
                if row.targets[0].id == "_": return ["evaluate", False, go(row.value)]
                return ["assign", go(row.targets[0]), go(row.value)]
            case ast.AugAssign():
                target = go(row.target)
                return ["assign", target, [BINARY[type(row.op)], target, go(row.value)]]
            case ast.Expr(): return ["evaluate", True, go(row.value)]
            case ast.Return(): return ["return", None if row.value is None else go(row.value)]
            case ast.Raise(): return ["raise", go(row.exc)]
            case ast.If(): return ["if", go(row.test), self.block(row.body), self.block(row.orelse)]
            case ast.While():
                test = None if isinstance(row.test, ast.Constant) and row.test.value is True else go(row.test)
                return ["while", test, self.block(row.body)]
            case ast.Break(): return ["jump", True]
            case ast.Continue(): return ["jump", False]
            case ast.Try():
                body = self.block(row.body)
                caught = row.handlers[0]
                # The printer names an error only if the handler reads it.
                error, handler = (None, self.block(caught.body)) if caught.name is None else self.block(caught.body, caught.name)
                return ["try", body, error, handler]
        raise ValueError("unexpected " + ast.dump(row))

    def module(self, tree):
        items = []
        for row in tree.body:
            if isinstance(row, ast.ImportFrom):
                for name in row.names:
                    own = name.asname or name.name
                    if row.module == "std.prelude": self.scopes[0][own] = name.name
                    else: items.append(["import", self.declare(own), row.module, name.name])
            else: items.append((self.declare(row.name if isinstance(row, ast.FunctionDef) else row.target.id), row))
        return [row if isinstance(row, list) else self.item(*row) for row in items]

    def item(self, number, row):
        if isinstance(row, ast.AnnAssign): return ["comptime", number, self.name(row.annotation.id), self.expression(row.value)]
        inputs, error, result = next(self.functions)
        error, result = error and self.name(error), result and self.name(result)
        types = [[convention or "", self.name(type_)] for convention, _, type_ in inputs]
        names = [name for _, name, _ in inputs]
        self.scopes.append({})
        for name in names: self.declare(name)
        body = self.block(row.body)
        self.scopes.pop()
        return ["def", number, types, error, result, body]

def shape(text):
    try:
        source, functions = python(text)
        return Shape(functions).module(ast.parse(source))
    except (SyntaxError, ValueError, StopIteration) as error:
        return "refused: " + str(error)

sys.setrecursionlimit(20000)
json.dump([shape(text) for text in json.load(sys.stdin)], sys.stdout)
