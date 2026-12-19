import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
from common import root_path, skill_map, skill_path
from check import inspect
from route import route, SIM_DOCS, WEB_DOCS, DATA_DOCS

class HomeRepoTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name)
        package=Path(__file__).resolve().parents[2]
        shutil.copytree(package/'homeRepo',self.root/'homeRepo',ignore=shutil.ignore_patterns('__pycache__'))
        shutil.copyfile(package/'AGENTS.md',self.root/'AGENTS.md')
        # Mock existing skill tree; these are intentionally empty fixtures, not real Skill tests.
        for name in ['skill/AGENTS.md','skill/README.md',*DATA_DOCS,'skill/observations/gyro-data-2026-12-19.md']+[skill_path(self.root,s) for s in skill_map(self.root).values()]:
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
    def test_simulation_documents(self):
        paths,_=route(self.root,['simulation','physics','simulation']); self.assertTrue(all(paths.count(p)==1 for p in SIM_DOCS)); self.assertEqual(paths.count('skill/skills/edu-simulation/SKILL.md'),1)
    def test_gis_includes_simulation(self):
        paths,_=route(self.root,['gis']); self.assertTrue(all(p in paths for p in SIM_DOCS))
    def test_simulation_project_ui(self):
        paths,_=route(self.root,['ui'],'pbfscape'); self.assertTrue(all(p in paths for p in SIM_DOCS))
    def test_non_simulation_ui(self):
        paths,_=route(self.root,['ui']); self.assertFalse(any(p in paths for p in SIM_DOCS))
    def test_explicit_simulation_ui(self):
        paths,_=route(self.root,['ui'],simulation=True); self.assertTrue(all(p in paths for p in SIM_DOCS))
    def test_missing_simulation_document(self):
        (self.root/SIM_DOCS[0]).unlink(); self.assertTrue(any(SIM_DOCS[0] in e for e in inspect(self.root)[0]))
    def test_acceptance_template_ids(self):
        import re
        ids=lambda p: re.findall(r'^\| ([A-Z][0-9]{2}) \|', (self.root/p).read_text(), re.M)
        ac=ids('homeRepo/workflow/SIMULATION-ACCEPTANCE.md'); report=ids('homeRepo/templates/SIMULATION-TEST-REPORT.md')
        self.assertEqual(len(ac),22); self.assertEqual(ac,report); self.assertEqual(len(ac),len(set(ac)))
    def test_web_docs_for_ui_and_simulation(self):
        for tasks in [['ui'],['simulation','gis']]:
            paths,_=route(self.root,tasks)
            self.assertTrue(all(paths.count(p)==1 for p in WEB_DOCS))
    def test_missing_public_gate(self):
        (self.root/'homeRepo/workflow/COPYRIGHT.md').unlink()
        self.assertTrue(any('COPYRIGHT.md' in e for e in inspect(self.root)[0]))
    def test_web_ids_and_template(self):
        import re
        doc=(self.root/'homeRepo/workflow/WEB-DELIVERY.md').read_text()
        template=(self.root/'homeRepo/templates/WEB-RELEASE-RECORD.md').read_text()
        self.assertEqual(re.findall(r'^## (W[0-9]{2})：',doc,re.M),
                         re.findall(r'^\| (W[0-9]{2}) \|',template,re.M))
        self.assertEqual(len(re.findall(r'^## W[0-9]{2}：',doc,re.M)),6)
    def test_copyright_ids(self):
        import re
        doc=(self.root/'homeRepo/templates/COPYRIGHT-CHECKLIST.md').read_text()
        self.assertEqual(re.findall(r'^\| (C[0-9]{2}) \|',doc,re.M),[f'C{i:02}' for i in range(1,7)])
    def test_recent_project_routes(self):
        for project in ['anomalocaris','gyro-laser-lab','stellar-lab']:
            paths,_=route(self.root,['ui'],project)
            self.assertTrue(all(p in paths for p in SIM_DOCS+WEB_DOCS))
        paths,_=route(self.root,[], 'island')
        self.assertIn('skill/skills/edu-deployment/SKILL.md',paths)
    def test_data_route(self):
        paths,_=route(self.root,['data','data'])
        self.assertEqual(paths.count('skill/skills/edu-data/SKILL.md'),1)
        self.assertTrue(all(paths.count(p)==1 for p in DATA_DOCS))
        self.assertFalse(any(p in paths for p in SIM_DOCS))
    def test_gyro_default_data(self):
        paths,_=route(self.root,[],'gyro-laser-lab')
        self.assertTrue(all(p in paths for p in DATA_DOCS+SIM_DOCS))
        self.assertIn('skill/skills/edu-data/SKILL.md',paths)
    def test_ui_without_data(self):
        paths,_=route(self.root,['ui'])
        self.assertFalse(any(p in paths for p in DATA_DOCS))
    def test_missing_data_checklist(self):
        (self.root/'skill/tests/DATA-CHECKLIST.md').unlink()
        self.assertTrue(any('DATA-CHECKLIST.md' in e for e in inspect(self.root)[0]))
if __name__=='__main__': unittest.main()
