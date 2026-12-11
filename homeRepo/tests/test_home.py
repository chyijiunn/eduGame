import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
from common import root_path, skill_map, skill_path
from check import inspect
from route import route

class HomeRepoTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name)
        package=Path(__file__).resolve().parents[2]
        shutil.copytree(package/'homeRepo',self.root/'homeRepo',ignore=shutil.ignore_patterns('__pycache__'))
        shutil.copyfile(package/'AGENTS.md',self.root/'AGENTS.md')
        # Mock existing skill tree; these are intentionally empty fixtures, not real Skill tests.
        for name in ['skill/AGENTS.md','skill/README.md']+[skill_path(self.root,s) for s in skill_map(self.root).values()]:
            f=self.root/name; f.parent.mkdir(parents=True,exist_ok=True); f.write_text('fixture',encoding='utf-8')
    def test_valid_fixture(self):
        errors,warnings=inspect(self.root); self.assertEqual(errors,[]); self.assertTrue(warnings)
    def test_missing_skill(self):
        (self.root/'skill/skills/edu-gis/SKILL.md').unlink(); self.assertTrue(any('Missing skill' in e for e in inspect(self.root)[0]))
    def test_route_dedup(self):
        paths,_=route(self.root,['gis','physics','gis']); self.assertEqual(paths.count('skill/skills/edu-gis/SKILL.md'),1); self.assertIn('skill/skills/edu-physics/SKILL.md',paths)
    def test_project_default(self):
        paths,notes=route(self.root,[], 'pbfscape'); self.assertIn('skill/skills/edu-gis/SKILL.md',paths); self.assertTrue(notes)
    def test_invalid_task(self):
        with self.assertRaises(ValueError): route(self.root,['made-up'])
    def test_path_escape(self):
        with self.assertRaises(ValueError): root_path(self.root,'../outside')
    def test_evidence_required(self):
        f=self.root/'homeRepo/projects/registry.json'; d=json.loads(f.read_text()); d['projects'][0]['verified_version']='0.91'; f.write_text(json.dumps(d)); self.assertTrue(any('evidence missing' in e for e in inspect(self.root)[0]))
    def test_duplicate_id(self):
        f=self.root/'homeRepo/projects/registry.json'; d=json.loads(f.read_text()); d['projects'].append(d['projects'][0]); f.write_text(json.dumps(d)); self.assertTrue(any('Duplicate project' in e for e in inspect(self.root)[0]))
if __name__=='__main__': unittest.main()
