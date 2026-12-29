#!/usr/bin/env python3
# scripts/check-python-undefined-names.py
# Usage: python3 -I scripts/check-python-undefined-names.py FILE...
# Exit 0: clean. Exit 1: findings, printed as "file:line name" ("*" for star imports).
# Exit 2: a file could not be parsed or read.
# Each file is checked on its own: a loaded name must be bound in that file
# (def, class, assignment, parameter, import, except, global, match) or be a builtin.
# Known limit: bindings are scope-insensitive, so a name bound in one function
# can hide a load of the same name in another function.
import ast, builtins, sys

EXTRA = {"__name__", "__file__", "__doc__", "__spec__", "__package__",
         "__builtins__", "__loader__", "__path__", "__class__"}
BUILTINS = set(dir(builtins)) | EXTRA

def scan(path):
    with open(path, encoding="utf-8") as fh:
        tree = ast.parse(fh.read(), filename=path)
    defs, loads, stars = set(), [], []
    for node in ast.walk(tree):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            defs.add(node.name)
        elif isinstance(node, ast.arg):
            defs.add(node.arg)
        elif isinstance(node, (ast.Import, ast.ImportFrom)):
            for a in node.names:
                if a.name == "*":
                    stars.append(node.lineno)
                else:
                    defs.add(a.asname or a.name.split(".")[0])
        elif isinstance(node, ast.ExceptHandler) and node.name:
            defs.add(node.name)
        elif isinstance(node, (ast.Global, ast.Nonlocal)):
            defs.update(node.names)
        elif type(node).__name__ in ("MatchAs", "MatchStar") and getattr(node, "name", None):
            defs.add(node.name)
        elif isinstance(node, ast.Name):
            if isinstance(node.ctx, ast.Store):
                defs.add(node.id)
            elif isinstance(node.ctx, ast.Load):
                loads.append((node.lineno, node.id))
    return defs, loads, stars

def main(argv):
    findings = []
    for path in argv:
        try:
            defs, loads, stars = scan(path)
        except SyntaxError as e:
            print(f"{path}:{e.lineno} syntax error: {e.msg}")
            return 2
        except (OSError, UnicodeDecodeError) as e:
            print(f"{path}:0 unreadable: {e}")
            return 2
        findings += [f"{path}:{line} *" for line in stars]
        findings += [f"{path}:{line} {name}" for line, name in loads
                     if name not in defs and name not in BUILTINS]
    for f in findings:
        print(f)
    return 1 if findings else 0

if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
