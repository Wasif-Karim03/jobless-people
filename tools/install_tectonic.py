#!/usr/bin/env python3
"""Install the pinned official Tectonic release into user-local directories.
No administrator permissions, shell installer or archive path extraction.
"""
import argparse,hashlib,io,json,platform,subprocess,tarfile,urllib.request
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('--install',action='store_true');a=p.parse_args()
version='0.17.0';link=Path.home()/'.local/bin/tectonic'
if link.exists():
 r=subprocess.run([str(link),'--version'],capture_output=True,text=True)
 if r.returncode==0 and r.stdout.strip()=='Tectonic '+version:print(r.stdout.strip()+' available at '+str(link));raise SystemExit(0)
 raise SystemExit('Existing compiler differs; inspect before replacing '+str(link))
if not a.install:raise SystemExit('Compiler missing. Pass --install to download pinned official Tectonic '+version)
arch={'arm64':'aarch64','x86_64':'x86_64'}.get(platform.machine())
if platform.system()!='Darwin' or not arch:raise SystemExit('This helper supports Apple Silicon/Intel macOS only.')
release=json.load(urllib.request.urlopen('https://api.github.com/repos/tectonic-typesetting/tectonic/releases/tags/tectonic%40'+version))
asset=next(x for x in release['assets']if x['name']==f'tectonic-{version}-{arch}-apple-darwin.tar.gz')
raw=urllib.request.urlopen(asset['browser_download_url']).read();sha=hashlib.sha256(raw).hexdigest()
if asset.get('digest')!='sha256:'+sha:raise SystemExit('Release asset checksum missing or mismatched; not installed.')
folder=Path.home()/'.local/lib/tectonic'/('tectonic-'+version);folder.mkdir(parents=True,exist_ok=True)
with tarfile.open(fileobj=io.BytesIO(raw),mode='r:gz') as archive:
 member=next(x for x in archive.getmembers()if x.isfile()and Path(x.name).name=='tectonic')
 target=folder/'tectonic';target.write_bytes(archive.extractfile(member).read());target.chmod(0o755)
link.parent.mkdir(parents=True,exist_ok=True);link.symlink_to(target)
(folder/'install.json').write_text(json.dumps({'release':release['html_url'],'asset':asset['name'],'archiveSha256':sha,'binarySha256':hashlib.sha256(target.read_bytes()).hexdigest()},indent=2)+'\n')
subprocess.run([str(link),'--version'],check=True)
