"""Run with Python 3.8+ in the destination directory. No dependencies."""
from hashlib import sha256
from pathlib import Path
from time import sleep
from urllib.request import urlopen

BASE = "https://github.com/networkWaveGen/networkwavegen.github.io/releases/download/libcity-datasets-20261217/"
SHA256 = "47d5413d5e4d2db316bbc21a1964af969d74dbca9a92c2f4dea9446f921e18d0"
PARTS = [
    ('Q-TRAFFIC.zip.part001', 134217728, '656b78f4685651b0b414733f72664f8532169933b426bd1cb7741999b256e85c'),
    ('Q-TRAFFIC.zip.part002', 134217728, 'eef2f79b0dc8460eeb0ef7e897327f86e98a77e18d5572985f470f08781f2599'),
    ('Q-TRAFFIC.zip.part003', 134217728, 'a8ddaaf62e28adaff4c4fd1d9a366ed96a545523ddfe231b2845834e2c387631'),
    ('Q-TRAFFIC.zip.part004', 134217728, 'af46df076df842874435935d51ee34afe03d8a7ede3b7bebad44e4cb65281d98'),
    ('Q-TRAFFIC.zip.part005', 134217728, '31569c400428e533ca6ae71df7774fb0defc6d64bde15df21f064134aef02b17'),
    ('Q-TRAFFIC.zip.part006', 134217728, 'ec13a46cba21a2c536984c62c60d723c83f24e967cc14e0a8ae25c9fb78f5316'),
    ('Q-TRAFFIC.zip.part007', 134217728, '52f7023be2100524ba87ff560eef5b8e30b7f8be1f9d1d23f1f93513d459616c'),
    ('Q-TRAFFIC.zip.part008', 134217728, 'c728dad136c83c75335c60843d9ccf0dbcc38bf3669290dc4e464689d2290a2f'),
    ('Q-TRAFFIC.zip.part009', 134217728, 'dd998ad253b62024c998d62dfec565c798c3e582544061891e8f9f9646677bee'),
    ('Q-TRAFFIC.zip.part010', 134217728, '2b4eb7f30b479228d8180a0724d6b399aac206eacaee2aac135b09b65520a701'),
    ('Q-TRAFFIC.zip.part011', 134217728, '09ed7aef80885ee4b1d2ffd1270961a272f52bc0cf149e9fbd6be9e544c7fc46'),
    ('Q-TRAFFIC.zip.part012', 134217728, '7a5ea50febcb65ce7a1785879a8214381a9e9c58e906a0aaf3fd5ca440489a29'),
    ('Q-TRAFFIC.zip.part013', 134217728, 'd06b1d4e8116754e21ee678d7f2b228ad91d239e6943018c7e3c517629994351'),
    ('Q-TRAFFIC.zip.part014', 134217728, 'e1338f7249ad9b34d013a690c60d68fbaf844ee48dd3913592f6fb69b6102d92'),
    ('Q-TRAFFIC.zip.part015', 134217728, '36d24d35a921d0fe51bfb6f1b222f279307e7a41673e653ae1712f4dc44c6b2c'),
    ('Q-TRAFFIC.zip.part016', 134217728, '9777b0e2d2ca3b5d2a5fc396a657a26e857ab8870194f10d93586b6468b147ee'),
    ('Q-TRAFFIC.zip.part017', 134217728, '125ccb64d76d9aa37adb65c8b9f1c4cc47c82b4f1d12c8c5b53040dc868b7f23'),
    ('Q-TRAFFIC.zip.part018', 134217728, '010797c9e91e12120a374635abdbb1f9e0e4c1811e14234ebd7daf7a8f0fccc3'),
    ('Q-TRAFFIC.zip.part019', 134217728, '547cc7100b06fcb1803cdfe0b8dc5e3711286ec05cae1fbfa80d6ac1ab2ece2b'),
    ('Q-TRAFFIC.zip.part020', 134217728, '53b88a2884b7dc87fd1895e87512de1b5e2f7c7fa54be3734bca598e8afe2ec9'),
    ('Q-TRAFFIC.zip.part021', 134217728, 'f05d11e5a339a23a53a8b5a6a38f01f9da3042b66193548282e93043933c8166'),
    ('Q-TRAFFIC.zip.part022', 134217728, 'f6864bccda71013c8778e326492ca63a9e853b850c6fde972c28db2a6cbdadb3'),
    ('Q-TRAFFIC.zip.part023', 134217728, '6c925c0615f090677c4ddeca5e3f210106accce757a822b3580f6c70ee6aa014'),
    ('Q-TRAFFIC.zip.part024', 134217728, 'c9a6f569f85ffe70734e491c252e4baf59308217841d208ca266869c17a55575'),
    ('Q-TRAFFIC.zip.part025', 100401043, '5323692487d074797bd1438eae2b3516ccd1922c3578317f91acf585b11c29f9'),
]


def checksum(path):
    digest = sha256()
    with path.open("rb") as source:
        for block in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def main():
    target = Path("Q-TRAFFIC.zip")
    pending = Path("Q-TRAFFIC.zip.partial")
    if target.exists():
        if checksum(target) == SHA256:
            print("Already downloaded and verified.")
            return
        raise SystemExit("Q-TRAFFIC.zip exists with a different hash. Use a new directory.")
    if pending.is_symlink():
        raise SystemExit("Choose a directory without a linked partial file.")
    with pending.open("r+b" if pending.exists() else "x+b") as out:
        for i, (name, size, expected) in enumerate(PARTS, 1):
            print(f"{i}/{len(PARTS)} {name}", flush=True)
            start = out.tell()
            if sha256(out.read(size)).hexdigest() == expected:
                continue
            for attempt in range(4):
                out.seek(start)
                digest = sha256()
                try:
                    with urlopen(BASE + name, timeout=90) as source:
                        for block in iter(lambda: source.read(1024 * 1024), b""):
                            if out.tell() + len(block) > start + size:
                                raise ValueError("Unexpected response size")
                            digest.update(block)
                            out.write(block)
                    if out.tell() == start + size and digest.hexdigest() == expected:
                        break
                    raise ValueError("Incorrect part checksum")
                except (OSError, ValueError) as error:
                    if attempt == 3:
                        raise SystemExit(f"{error}. Re-run to resume.")
                    sleep(2 ** attempt)
        out.truncate()
    if checksum(pending) != SHA256:
        raise SystemExit("Final SHA-256 mismatch.")
    if target.exists():
        raise SystemExit("Destination appeared during download. Keeping partial file.")
    pending.rename(target)
    print("Verified:", target, SHA256)


if __name__ == "__main__":
    main()
