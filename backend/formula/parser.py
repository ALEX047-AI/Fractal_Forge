"""Safe parser for a small complex-valued expression language.

The language is deliberately tiny and is *interpreted* from an AST — user input
is never passed to ``eval``/``exec`` or compiled into Python/JS code.

Grammar (precedence from low to high)::

    expr    := term (('+' | '-') term)*
    term    := unary (('*' | '/') unary)*
    unary   := ('-' | '+') unary | power
    power   := primary ('^' unary)?          # right-associative
    primary := NUMBER | IMAG | NAME | NAME '(' expr (',' expr)* ')' | '(' expr ')'

NUMBER: ``12``, ``0.5``, ``.5``, ``1e-3``;  IMAG: ``2i``, ``0.5i``.
Names: variables ``z``, ``c``, ``pixel``, constants ``i``, ``pi``, ``e`` and
user parameters (``a``, ``b``, ``k1`` …).  Functions are an explicit whitelist.
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass, field
from typing import Any

from ..errors import FFError

MAX_LENGTH = 300
MAX_TOKENS = 200
MAX_NODES = 120
MAX_DEPTH = 32

FUNCTIONS: dict[str, int] = {
    "sin": 1,
    "cos": 1,
    "tan": 1,
    "sinh": 1,
    "cosh": 1,
    "tanh": 1,
    "exp": 1,
    "log": 1,
    "sqrt": 1,
    "abs": 1,
    "conj": 1,
    "re": 1,
    "im": 1,
    "arg": 1,
    "recip": 1,
    "pow": 2,
}
CONSTANTS: dict[str, complex] = {"i": 1j, "pi": math.pi, "e": math.e}
VARIABLES = ("z", "c", "pixel")
RESERVED = set(FUNCTIONS) | set(CONSTANTS) | set(VARIABLES)
PARAM_NAME = re.compile(r"^[a-z][a-z0-9_]{0,15}$")

_REPLACE = [("·", "*"), ("×", "*"), ("−", "-"), ("÷", "/"), ("²", "^2"), ("³", "^3"), ("**", "^")]


class FormulaError(FFError):
    """Invalid formula; ``position`` is the character offset in the normalised text (or None)."""

    def __init__(self, code: str, position: int | None = None, **params: Any) -> None:
        super().__init__(code, **params)
        self.position = position

    @property
    def message(self) -> str:
        """Russian text of the error (kept for callers that predate machine codes)."""
        return str(self)


@dataclass(frozen=True)
class Token:
    kind: str  # num | imag | name | op | end
    text: str
    pos: int
    value: float = 0.0


@dataclass
class Num:
    value: complex


@dataclass
class Var:
    name: str


@dataclass
class Unary:
    op: str
    arg: Node


@dataclass
class Binary:
    op: str
    a: Node
    b: Node


@dataclass
class Call:
    name: str
    args: list[Node] = field(default_factory=list)


Node = Num | Var | Unary | Binary | Call


def normalize(src: str) -> str:
    """Map typographic operators to ASCII and drop a ``lhs =`` prefix (``z_{n+1} = …``, ``f(z) = …``)."""
    s = src.strip()
    for a, b in _REPLACE:
        s = s.replace(a, b)
    # allow "z_{n+1} = ..." / "f(z) = ..." prefixes
    if "=" in s:
        s = s.split("=", 1)[1]
    return s.strip()


# ASCII only: Python's \d would also accept e.g. Arabic-Indic digits, which the UI does not highlight
_NUM = re.compile(r"(\d+\.\d*|\.\d+|\d+)([eE][+-]?\d+)?", re.ASCII)
_NAME = re.compile(r"[A-Za-z_][A-Za-z0-9_]*")


def tokenize(src: str) -> list[Token]:
    """Split normalised text into tokens; raises :class:`FormulaError` with the offending position."""
    if len(src) > MAX_LENGTH:
        raise FormulaError("formula_too_long", max=MAX_LENGTH)
    tokens: list[Token] = []
    i = 0
    while i < len(src):
        ch = src[i]
        if ch.isspace():
            i += 1
            continue
        m = _NUM.match(src, i)
        if m:
            text = m.group(0)
            value = float(text)
            if not math.isfinite(value):
                raise FormulaError("formula_number_too_large", i)
            j = m.end()
            if (
                j < len(src)
                and src[j] == "i"
                and not (j + 1 < len(src) and (src[j + 1].isalnum() or src[j + 1] == "_"))
            ):
                tokens.append(Token("imag", text + "i", i, value))
                i = j + 1
            else:
                tokens.append(Token("num", text, i, value))
                i = j
            continue
        m = _NAME.match(src, i)
        if m:
            tokens.append(Token("name", m.group(0).lower(), i))
            i = m.end()
            continue
        if ch in "+-*/^(),":
            tokens.append(Token("op", ch, i))
            i += 1
            continue
        raise FormulaError("formula_bad_char", i, char=ch)
    if len(tokens) > MAX_TOKENS:
        raise FormulaError("formula_too_many_tokens")
    tokens.append(Token("end", "", len(src)))
    return tokens


class _Parser:
    def __init__(self, tokens: list[Token], params: set[str]) -> None:
        self.t = tokens
        self.p = 0
        self.params = params
        self.nodes = 0

    def peek(self) -> Token:
        return self.t[self.p]

    def take(self) -> Token:
        tok = self.t[self.p]
        self.p += 1
        return tok

    def expect(self, text: str) -> Token:
        tok = self.peek()
        if tok.text != text or tok.kind != "op":
            if tok.kind == "end":
                raise FormulaError("formula_expected_at_end", tok.pos, expected=text)
            raise FormulaError("formula_expected", tok.pos, expected=text, found=tok.text)
        return self.take()

    def node(self, n: Node, depth: int) -> Node:
        self.nodes += 1
        if self.nodes > MAX_NODES:
            raise FormulaError("formula_too_complex")
        if depth > MAX_DEPTH:
            raise FormulaError("formula_too_deep")
        return n

    def expr(self, d: int = 0) -> Node:
        n = self.term(d + 1)
        while self.peek().kind == "op" and self.peek().text in "+-":
            op = self.take().text
            n = self.node(Binary(op, n, self.term(d + 1)), d)
        return n

    def term(self, d: int) -> Node:
        n = self.unary(d + 1)
        while self.peek().kind == "op" and self.peek().text in "*/":
            op = self.take().text
            n = self.node(Binary(op, n, self.unary(d + 1)), d)
        return n

    def unary(self, d: int) -> Node:
        tok = self.peek()
        if tok.kind == "op" and tok.text in "+-":
            self.take()
            arg = self.unary(d + 1)
            return arg if tok.text == "+" else self.node(Unary("-", arg), d)
        return self.power(d + 1)

    def power(self, d: int) -> Node:
        base = self.primary(d + 1)
        if self.peek().kind == "op" and self.peek().text == "^":
            self.take()
            return self.node(Binary("^", base, self.unary(d + 1)), d)
        return base

    def primary(self, d: int) -> Node:
        if d > MAX_DEPTH:
            raise FormulaError("formula_too_deep", self.peek().pos)
        tok = self.take()
        if tok.kind == "num":
            return self.node(Num(complex(tok.value)), d)
        if tok.kind == "imag":
            return self.node(Num(complex(0.0, tok.value)), d)
        if tok.kind == "name":
            name = tok.text
            if self.peek().kind == "op" and self.peek().text == "(":
                if name not in FUNCTIONS:
                    raise FormulaError("formula_unknown_function", tok.pos, name=name)
                self.take()
                args = [self.expr(d + 1)]
                while self.peek().kind == "op" and self.peek().text == ",":
                    self.take()
                    args.append(self.expr(d + 1))
                self.expect(")")
                if len(args) != FUNCTIONS[name]:
                    raise FormulaError("formula_arg_count", tok.pos, name=name, count=FUNCTIONS[name])
                return self.node(Call(name, args), d)
            if name in FUNCTIONS:
                raise FormulaError("formula_paren_expected", tok.pos, name=name)
            if name in CONSTANTS:
                return self.node(Num(CONSTANTS[name]), d)
            if name in VARIABLES or name in self.params:
                return self.node(Var(name), d)
            raise FormulaError("formula_unknown_variable", tok.pos, name=name)
        if tok.kind == "op" and tok.text == "(":
            n = self.expr(d + 1)
            self.expect(")")
            return n
        if tok.kind == "end":
            raise FormulaError("formula_unexpected_end", tok.pos)
        raise FormulaError("formula_unexpected_token", tok.pos, token=tok.text)


def parse(src: str, params: set[str] | None = None) -> Node:
    """Parse ``src`` into an AST; ``params`` are the allowed user parameter names."""
    params = set(params or ())
    for name in params:
        if not PARAM_NAME.match(name) or name in RESERVED:
            raise FormulaError("formula_bad_param_name", name=name)
    text = normalize(src)
    if not text:
        raise FormulaError("formula_empty", 0)
    parser = _Parser(tokenize(text), params)
    node = parser.expr()
    tail = parser.peek()
    if tail.kind != "end":
        raise FormulaError("formula_trailing", tail.pos, token=tail.text)
    return node


def to_text(n: Node) -> str:
    """Canonical (fully parenthesised where needed) textual form."""
    prec = {"+": 1, "-": 1, "*": 2, "/": 2, "^": 4}

    def fmt_num(v: complex) -> str:
        def f(x: float) -> str:
            return f"{x:.12g}"

        if v.imag == 0:
            return f(v.real)
        if v.real == 0:
            return "i" if v.imag == 1 else f"{f(v.imag)}i"
        return f"({f(v.real)}{'+' if v.imag >= 0 else '-'}{f(abs(v.imag))}i)"

    def go(n: Node, parent: int) -> str:
        if isinstance(n, Num):
            return fmt_num(n.value)
        if isinstance(n, Var):
            return n.name
        if isinstance(n, Unary):
            s = "-" + go(n.arg, 3)
            return f"({s})" if parent > 3 else s
        if isinstance(n, Call):
            return f"{n.name}({', '.join(go(a, 0) for a in n.args)})"
        p = prec[n.op]
        right_p = p + (0 if n.op == "^" else 1)
        left_p = p + (1 if n.op == "^" else 0)
        s = (
            f"{go(n.a, left_p)} {n.op} {go(n.b, right_p)}"
            if n.op in "+-"
            else f"{go(n.a, left_p)}{n.op}{go(n.b, right_p)}"
        )
        return f"({s})" if p < parent else s

    return go(n, 0)


def collect(n: Node) -> tuple[set[str], set[str], int]:
    """Return (variables, functions, node_count)."""
    vars_, funcs = set(), set()
    count = 0

    def go(m: Node) -> None:
        nonlocal count
        count += 1
        if isinstance(m, Var):
            vars_.add(m.name)
        elif isinstance(m, Unary):
            go(m.arg)
        elif isinstance(m, Binary):
            go(m.a)
            go(m.b)
        elif isinstance(m, Call):
            funcs.add(m.name)
            for a in m.args:
                go(a)

    go(n)
    return vars_, funcs, count


def degree_in_z(n: Node) -> float | None:
    """Polynomial degree in ``z`` if the expression is a polynomial in z, else None."""

    def go(m: Node) -> float | None:
        if isinstance(m, Num):
            return 0.0
        if isinstance(m, Var):
            return 1.0 if m.name == "z" else 0.0
        if isinstance(m, Unary):
            return go(m.arg)
        if isinstance(m, Call):
            inner = [go(a) for a in m.args]
            if all(x == 0 for x in inner if x is not None) and None not in inner:
                return 0.0
            if m.name == "conj" and inner[0] is not None:
                return inner[0]
            return None
        a, b = go(m.a), go(m.b)
        if a is None or b is None:
            return None
        if m.op in "+-":
            return max(a, b)
        if m.op == "*":
            return a + b
        if m.op == "/":
            return a if b == 0 else None
        if m.op == "^":
            if b == 0 and isinstance(m.b, Num) and m.b.value.imag == 0 and m.b.value.real >= 0:
                return a * m.b.value.real
            return None if a else 0.0
        return None

    return go(n)
