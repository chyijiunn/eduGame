"""Read-only helpers for the eduGame homeRepo CLI."""
from pathlib import Path
import json

def load(root, path):
    return json.loads((root / path).read_text(encoding='utf-8'))

def root_path(root, relative):
    if not isinstance(relative, str) or not relative or Path(relative).is_absolute():
        raise ValueError('Expected nonempty relative path')
    root = root.resolve()
    p = (root / relative).resolve()
    if not p.is_relative_to(root):
        raise ValueError('Path escapes repository root: ' + relative)
    return p

def registry(root):
    data = load(root, 'homeRepo/projects/registry.json')
    if data['schema_version'] != 1 or data['scope'] != 'maker/eduGame':
        raise ValueError('Unsupported registry schema or scope')
    return data['projects']

def skill_map(root):
    data = load(root, 'homeRepo/skill-map.json')
    if data['schema_version'] != 1:
        raise ValueError('Unsupported skill-map schema')
    return data['skills']

def skill_path(root, name):
    if not isinstance(name, str) or not name.startswith('edu-') or not name.replace('-', '').isalnum():
        raise ValueError('Invalid skill name')
    path = 'skill/skills/' + name + '/SKILL.md'
    root_path(root, path)
    return path
