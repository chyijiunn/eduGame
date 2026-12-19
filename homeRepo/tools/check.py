"""Validate installed management files and references; never write or use network."""
import argparse
import sys
sys.dont_write_bytecode = True
from pathlib import Path
from common import registry, skill_map, skill_path, root_path

REQUIRED = ['AGENTS.md','homeRepo/AGENTS.md','homeRepo/README.md','homeRepo/VERSION',
'homeRepo/CHANGELOG.md','homeRepo/wiki/INDEX.md','homeRepo/projects/README.md',
'homeRepo/workflow/DEVELOPMENT.md','homeRepo/workflow/PERMISSIONS.md','homeRepo/workflow/RELEASE.md',
'homeRepo/workflow/HANDOFF.md','homeRepo/workflow/LEARNING.md','homeRepo/templates/TASK.md',
'homeRepo/templates/HANDOFF.md','homeRepo/templates/LEARNING-PROPOSAL.md',
'homeRepo/workflow/SIMULATION.md','homeRepo/workflow/SIMULATION-ACCEPTANCE.md',
'homeRepo/wiki/SIMULATION-FOUNDATIONS.md','homeRepo/templates/SIMULATION-MODEL-SPEC.md',
'homeRepo/templates/SIMULATION-TEST-REPORT.md','homeRepo/integration/README.md','homeRepo/integration/CLAUDE.md','skill/AGENTS.md','skill/README.md']

REQUIRED += ['homeRepo/workflow/WEB-DELIVERY.md','homeRepo/workflow/COPYRIGHT.md',
'homeRepo/wiki/REFERENCES.md','homeRepo/wiki/MAKER-LESSONS-2026-12.md',
'homeRepo/THIRD-PARTY-NOTICES.md','homeRepo/templates/WEB-RELEASE-RECORD.md',
'homeRepo/templates/SOURCE-RECORD.md','homeRepo/templates/COPYRIGHT-CHECKLIST.md','skill/templates/DATA-RECORD-SPEC.md','skill/tests/DATA-CHECKLIST.md','skill/skills/edu-data/references/DATA-WORKFLOW.md','skill/skills/edu-data/references/SOURCES.md','skill/observations/gyro-data-2026-12-19.md']

def inspect(root):
    errors, warnings = [], []
    for path in REQUIRED:
        if not root_path(root, path).is_file():
            errors.append('Missing file: '+path)
    try:
        skills = skill_map(root)
        if set(skills) != {'ui','simulation','physics','gameplay','performance','debug','deployment','gis','data'} or len(set(skills.values())) != 9:
            errors.append('Expected nine unique skill routes')
        for name in skills.values():
            path = skill_path(root, name)
            if not root_path(root,path).is_file(): errors.append('Missing skill: '+path)
        seen=set()
        for p in registry(root):
            pid=p['id']
            if pid in seen: errors.append('Duplicate project ID: '+pid)
            seen.add(pid)
            if not set(p['tasks']).issubset(skills): errors.append('Unknown task: '+pid)
            path=p['repo_path']
            if path is not None:
                exists=root_path(root,path).is_dir()
                if p['path_verified'] and not exists: errors.append('Verified project path missing: '+pid)
                elif not p['path_verified']: warnings.append('Unverified project path: '+pid)
            elif p['path_verified']: errors.append('Verified project path is null: '+pid)
            else: warnings.append('Project path not recorded: '+pid)
            if not p['verified_version']: warnings.append('No verified version: '+pid)
            if not p['deployed_version']: warnings.append('No verified deployed version: '+pid)
            if (p['verified_version'] or p['deployed_version']) and not p.get('evidence'):
                errors.append('Version evidence missing: '+pid)
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as e:
        errors.append('Invalid registry or skill map: '+str(e))
    return errors,warnings

def main():
    ap=argparse.ArgumentParser(description=__doc__); ap.add_argument('--root',type=Path,default=Path(__file__).resolve().parents[2]); args=ap.parse_args()
    errors,warnings=inspect(args.root)
    for x in errors: print('FAIL:',x)
    for x in warnings: print('WARN:',x)
    print(f'{len(errors)} errors, {len(warnings)} warnings. Management structure only; not application validation.')
    return int(bool(errors))
if __name__=='__main__': raise SystemExit(main())
