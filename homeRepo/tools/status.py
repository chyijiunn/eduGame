"""Print project registry status; never infer deployment from conversation versions."""
import argparse
import sys
sys.dont_write_bytecode = True
from pathlib import Path
from common import registry

def main():
    ap=argparse.ArgumentParser(description=__doc__); ap.add_argument('--root',type=Path,default=Path(__file__).resolve().parents[2]); args=ap.parse_args()
    for p in registry(args.root):
        print(f"{p['id']}: conversation={p['conversation_version'] or '?'} | verified={p['verified_version'] or '?'} | deployed={p['deployed_version'] or '?'} | path={p['repo_path'] or '?'} | path_verified={p['path_verified']}")
    print('Registry only. No live deployment check.')
if __name__=='__main__': main()
