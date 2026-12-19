"""Print the minimal reading route; no auto-loading, writes, or execution."""
import argparse
import sys
sys.dont_write_bytecode = True
from pathlib import Path
from common import registry, skill_map, skill_path, root_path

WEB_DOCS = ['homeRepo/workflow/WEB-DELIVERY.md','homeRepo/workflow/COPYRIGHT.md',
            'homeRepo/wiki/REFERENCES.md','homeRepo/templates/WEB-RELEASE-RECORD.md',
            'homeRepo/templates/SOURCE-RECORD.md','homeRepo/templates/COPYRIGHT-CHECKLIST.md']
DATA_DOCS = ['skill/templates/DATA-RECORD-SPEC.md','skill/tests/DATA-CHECKLIST.md',
             'skill/skills/edu-data/references/DATA-WORKFLOW.md','skill/skills/edu-data/references/SOURCES.md']
SIM_TASKS = {'simulation', 'physics', 'gis'}
SIM_DOCS = ['homeRepo/workflow/SIMULATION.md', 'homeRepo/workflow/SIMULATION-ACCEPTANCE.md',
            'homeRepo/wiki/SIMULATION-FOUNDATIONS.md', 'homeRepo/templates/SIMULATION-MODEL-SPEC.md',
            'homeRepo/templates/SIMULATION-TEST-REPORT.md']

def route(root, tasks, project=None, simulation=False):
    skills=skill_map(root)
    routes=['AGENTS.md','homeRepo/AGENTS.md','homeRepo/projects/registry.json','skill/AGENTS.md']
    notes=[]
    if project:
        found=next((p for p in registry(root) if p['id']==project),None)
        if not found: raise ValueError('Unknown project: '+project)
        path=found['repo_path']
        if path and found['path_verified'] and root_path(root,path).is_dir():
            notes.append('Inspect actual project files and version: '+path)
        else: notes.append('Locate actual project before editing: '+project)
        if not tasks: tasks=found['tasks']
        elif 'data' in found['tasks'] and 'data' not in tasks:
            notes.append('For changes to records, charts, storage or export, add --task data.')
        simulation = simulation or bool(SIM_TASKS.intersection(found['tasks']))
    if not tasks: raise ValueError('Specify --task or --project')
    simulation = simulation or bool(SIM_TASKS.intersection(tasks))
    if simulation:
        routes.extend(SIM_DOCS)
        tasks = [*tasks, 'simulation']
        notes.append('Simulation gates apply; use full or scoped workflow based on impact.')
    for t in dict.fromkeys(tasks):
        if t not in skills: raise ValueError('Unknown task: '+t)
        routes.append(skill_path(root,skills[t]))
    if 'data' in tasks:
        routes+=DATA_DOCS
        notes.append('Data checklist applies; integrate evidence into the existing report.')
    routes+=WEB_DOCS
    routes+=['homeRepo/workflow/DEVELOPMENT.md','homeRepo/workflow/PERMISSIONS.md','homeRepo/workflow/RELEASE.md']
    return routes,notes

def main():
    ap=argparse.ArgumentParser(description=__doc__); ap.add_argument('--root',type=Path,default=Path(__file__).resolve().parents[2]); ap.add_argument('--task',action='append',default=[]); ap.add_argument('--project'); ap.add_argument('--simulation',action='store_true'); args=ap.parse_args()
    try:
        paths,notes=route(args.root,args.task,args.project,args.simulation)
        missing=0
        for i,p in enumerate(paths,1):
            ok=root_path(args.root,p).is_file(); missing+=not ok
            print(f'{i}. {p}'+(' [MISSING]' if not ok else ''))
        for n in notes: print('NOTE:',n)
        return int(bool(missing))
    except (OSError,ValueError,KeyError,TypeError) as e:
        ap.exit(2,f'ERROR: {e}\n')
if __name__=='__main__': raise SystemExit(main())
