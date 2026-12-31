"""Patch only the archive transfer in the pinned OpenWrt action for retry jobs."""
from pathlib import Path
import shutil

root = Path(".github/actions/openwrt-sdk")
shutil.copyfile("scripts/sdk_parts.py", root / "sdk_parts.py")
with (root / "Dockerfile").open("a") as docker:
    docker.write("\nCOPY sdk_parts.py /sdk_parts.py\n")
entry = root / "entrypoint.sh"
script = entry.read_text()
old = "[ ! -f setup.sh ] || bash setup.sh"
if script.count(old) != 1:
    raise SystemExit("SDK startup script changed")
# Preserve the setup script's verification of both signed sums and archive bytes.
new = r'''if [ -f setup.sh ]; then
    grep -Fq 'gpg ' setup.sh
    grep -Fq 'sha256sum -c' setup.sh
    grep -Fq 'wget -nv "$FILE_HOST/$DOWNLOAD_PATH/$file_name"' setup.sh
    sed 's|^wget -nv "\$FILE_HOST/\$DOWNLOAD_PATH/\$file_name"$|python3 /sdk_parts.py "$FILE_HOST/$DOWNLOAD_PATH/$file_name"|' setup.sh > /tmp/setup-parts.sh
    grep -Fq 'python3 /sdk_parts.py' /tmp/setup-parts.sh
    bash /tmp/setup-parts.sh
fi'''
entry.write_text(script.replace(old, new))
