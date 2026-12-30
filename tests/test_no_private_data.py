"""The theme must not carry anyone's real family data, internal hosts or secrets.

The forbidden words are stored hashed, so this file does not itself spread them.
"""
import hashlib
import os
import re
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# sha256 of lowercase words that must never appear (surnames, places and hosts of the
# private project this theme was extracted from).
FORBIDDEN = set()  # extend via tests/forbidden.sha256
FORBIDDEN_FILE = os.path.join(os.path.dirname(__file__), 'forbidden.sha256')
SKIP_DIRS = {'.git', '.gstack', 'public', 'resources', '__pycache__', 'node_modules'}
TOKEN = re.compile(r'(?i)(api[_-]?key|secret|token|password)\s*[:=]\s*["\'][A-Za-z0-9_\-]{16,}')
HOME = re.compile(r'/home/[a-z][a-z0-9_-]+/|/Users/[A-Za-z][A-Za-z0-9_-]+/')


def _read(f):
    with open(f, encoding='utf-8', errors='ignore') as fh:
        return fh.read()


def files():
    for base, dirs, names in os.walk(ROOT):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for n in names:
            if n.endswith(('.png', '.jpg', '.pdf', '.pyc')) or n == 'forbidden.sha256':
                continue
            yield os.path.join(base, n)


class NoPrivateData(unittest.TestCase):
    def forbidden(self):
        hashes = set(FORBIDDEN)
        if os.path.isfile(FORBIDDEN_FILE):
            hashes |= {l.strip() for l in _read(FORBIDDEN_FILE).splitlines() if l.strip() and not l.startswith('#')}
        return hashes

    def test_no_forbidden_words(self):
        hashes = self.forbidden()
        hits = []
        for f in files():
            text = _read(f).lower()
            for w in set(re.findall(r'[a-ząćęłńóśźżäöüß.-]{4,}', text)):
                for part in {w, w.strip('.-')}:
                    if hashlib.sha256(part.encode()).hexdigest() in hashes:
                        hits.append((os.path.relpath(f, ROOT), part[:2] + '…'))
        self.assertEqual(hits, [])

    def test_no_secrets_or_home_paths(self):
        bad = []
        for f in files():
            text = _read(f)
            if TOKEN.search(text):
                bad.append((os.path.relpath(f, ROOT), 'token-like'))
            if HOME.search(text):
                bad.append((os.path.relpath(f, ROOT), 'home path'))
        self.assertEqual(bad, [])


if __name__ == '__main__':
    unittest.main()
