from pathlib import Path
from html.parser import HTMLParser
import re
ROOT = Path(__file__).resolve().parents[1]
class Parser(HTMLParser):
    def __init__(self): super().__init__(); self.ids=set(); self.errors=[]
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if 'id' in a:
            if a['id'] in self.ids: self.errors.append('Duplicate id '+a['id'])
            self.ids.add(a['id'])
        if tag in ('script','img','iframe','link','audio','video','source') and any(a.get(k) and not a[k].startswith('data:') for k in ('src','href')): self.errors.append('External resource '+str(a))
paths=list((ROOT/'skills').glob('*/SKILL.md'))
expected={'edu-ui-design','edu-simulation','edu-physics','edu-gameplay','edu-performance','edu-debug','edu-deployment','edu-gis','edu-data'}
assert {p.parent.name for p in paths}==expected, 'Expected nine named skills'
for p in paths:
    text=p.read_text(encoding='utf-8'); m=re.match(r'\A---\nname: ([a-z0-9-]+)\ndescription: "([^"\n]+)"\n---\n',text)
    assert m and m[1]==p.parent.name and len(m[1])<=64 and len(m[2])<=1024, p
for name in ['README.md','AGENTS.md','LICENSE','NOTICE','CHANGELOG.md','knowledge/sources.md','proposals/TEMPLATE.md','tests/core.test.cjs','tests/browser_test.py','tests/GIS-CHECKLIST.md','knowledge/gis-sources.md','observations/pbfscape-2026-12-07.md','proposals/pbfscape-next-validation.md','skills/edu-data/references/DATA-WORKFLOW.md','skills/edu-data/references/SOURCES.md','templates/DATA-RECORD-SPEC.md','tests/DATA-CHECKLIST.md','observations/gyro-data-2026-12-19.md']:
    assert (ROOT/name).is_file(), name
source=(ROOT/'templates/lab.html.in').read_text(encoding='utf-8'); core=(ROOT/'templates/core.js').read_text(encoding='utf-8'); html=(ROOT/'examples/friction-lab.html').read_text(encoding='utf-8')
assert html==source.replace('/*__EDUGAME_CORE__*/',core), 'Rebuild example'
p=Parser(); p.feed(html); assert not p.errors,p.errors
assert not re.search(r'\b(?:fetch\s*\(|XMLHttpRequest|WebSocket\s*\()',html), 'Unexpected network API'
for id in re.findall(r"\$\('([^']+)'\)",html): assert id in p.ids,id
print('PASS: nine skill headers, required files, generated HTML, IDs and offline resource checks')
