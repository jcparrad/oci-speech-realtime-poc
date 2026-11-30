#!/usr/bin/env python3
"""Guardas acotadas para publicacion. Nunca imprime valores ni recorre privados."""
import argparse
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent
FORBIDDEN = {'.secrets', 'api_keys', '_plans', '.git', 'node_modules', 'dist',
             'salidas_locales', 'distribucion_local', '__pycache__'}
SUFFIXES = {'.pem', '.key', '.p12', '.pfx', '.p8', '.jks', '.log', '.zip',
            '.wav', '.mp3', '.m4a', '.ogg', '.webm', '.pcm'}
RULES = {
    'private-key': re.compile(rb'-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----'),
    'oci-identifier': re.compile(rb'ocid1\.[a-z]+\.oc\d+\.[a-z0-9.-]{24,}', re.I),
    'fingerprint': re.compile(rb'(?<![a-f0-9])(?:[a-f0-9]{2}:){15}[a-f0-9]{2}(?![a-f0-9])', re.I),
    'jwt': re.compile(rb'\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\b'),
    'github-token': re.compile(rb'\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b'),
    'personal-path': re.compile(rb'/(?:Users|home)/[A-Za-z0-9_.-]+/'),
}


def allowed(name):
    p = PurePosixPath(name)
    return (bool(name) and not p.is_absolute() and '..' not in p.parts and '\\' not in name
            and not any(part in FORBIDDEN for part in p.parts)
            and not (p.name.startswith('.env') and p.name != '.env.example')
            and p.suffix.lower() not in SUFFIXES)


def git(*args):
    return subprocess.check_output(['git', '-C', str(ROOT), *args], stderr=subprocess.DEVNULL)


def findings(data):
    # PNG artwork needs a separate visual review; never treat a byte scan as OCR.
    return [(rule, data[:match.start()].count(b'\n') + 1)
            for rule, regex in RULES.items() for match in regex.finditer(data)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    group.add_argument('--staged', action='store_true', help='Examinar solo el indice Git, no archivos privados')
    group.add_argument('--history', action='store_true', help='Examinar lista permitida e historial Git disponible')
    args = parser.parse_args()
    failures = []
    count = 0

    def inspect(name, data, revision='worktree'):
        nonlocal count
        count += 1
        failures.extend({'path': name, 'rule': rule, 'line': line, 'revision': revision}
                        for rule, line in findings(data))

    tracked = [x.decode() for x in git('ls-files', '-z').split(b'\0') if x]
    for name in tracked:
        if not allowed(name):
            failures.append({'path': name, 'rule': 'forbidden-path-not-opened'})
    if args.staged:
        for name in tracked:
            if allowed(name):
                mode = git('ls-files', '-s', '--', name).split(b' ', 1)[0]
                if mode == b'120000':
                    failures.append({'path': name, 'rule': 'symlink-not-opened'})
                else:
                    inspect(name, git('show', ':' + name), 'index')
    else:
        names = json.loads((ROOT / 'config/archivos_distribucion.json').read_text())
        if not isinstance(names, list) or not names or len(names) != len(set(names)):
            raise ValueError('Inventario invalido')
        for name in names:
            if not isinstance(name, str) or not allowed(name):
                failures.append({'rule': 'forbidden-allowlist-entry-not-opened'})
                continue
            path = ROOT / name
            inside = [path, *list(path.parents)[:len(PurePosixPath(name).parts) - 1]]
            if any(p.is_symlink() for p in inside):
                failures.append({'path': name, 'rule': 'symlink-not-opened'})
                continue
            inspect(name, path.read_bytes())
    if args.history:
        for entry in git('rev-list', '--objects', '--all').decode().splitlines():
            parts = entry.split(' ', 1)
            if len(parts) != 2:
                continue
            oid, name = parts
            if not name:
                continue
            if not allowed(name):
                failures.append({'path': name, 'rule': 'historical-forbidden-path-not-opened'})
                continue
            if git('cat-file', '-t', oid).strip() == b'blob':
                inspect(name, git('cat-file', 'blob', oid), oid[:12])
    print(json.dumps({'checked': count, 'findings': failures}, ensure_ascii=False))
    return 1 if failures else 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except (OSError, ValueError, TypeError, subprocess.CalledProcessError):
        print('No se completo la revision. Revisar inventario/Git sin publicar valores.', file=sys.stderr)
        sys.exit(2)
