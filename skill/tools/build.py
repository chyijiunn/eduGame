from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
marker = '/*__EDUGAME_CORE__*/'
source = (ROOT/'templates/lab.html.in').read_text(encoding='utf-8')
core = (ROOT/'templates/core.js').read_text(encoding='utf-8')
assert source.count(marker) == 1 and '</script' not in core.lower()
output = ROOT/'examples/friction-lab.html'
output.parent.mkdir(exist_ok=True)
output.write_text(source.replace(marker, core), encoding='utf-8')
print('Built', output.relative_to(ROOT))
