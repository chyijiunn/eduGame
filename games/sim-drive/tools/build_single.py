from pathlib import Path
import re
root=Path(__file__).resolve().parents[1]
s=(root/'index.html').read_text()
s=s.replace('data-distribution="modular"','data-distribution="standalone"')
s=s.replace('<link rel="stylesheet" href="ui/style.css">','<style>'+ (root/'ui/style.css').read_text()+'</style>')
s=re.sub(r'<link rel="stylesheet" href="([^"]+)">',lambda m:'<style>'+ (root/m[1]).read_text()+'</style>',s)
s=re.sub(r'<script src="([^"\n]+)"></script>',lambda m:'<script>\n'+(root/m[1]).read_text()+'\n</script>',s)
(root/'sim_drive_v0.84.4.1.html').write_text(s)
