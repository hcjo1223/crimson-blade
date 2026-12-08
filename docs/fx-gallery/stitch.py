import sys, glob, os, re
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
os.makedirs(dst, exist_ok=True)
names = sorted({re.sub(r'_\d+\.png$', '', os.path.basename(p)) for p in glob.glob(src + '/*.png')})
for n in names:
    fr = [Image.open(f'{src}/{n}_{i}.png').convert('RGB') for i in range(3) if os.path.exists(f'{src}/{n}_{i}.png')]
    h = 272
    w = round(h * fr[0].width / fr[0].height)  # keep the capture's aspect (wide scenes stay wide)
    out = Image.new('RGB', (w * len(fr) + 4 * (len(fr) - 1), h), (60, 50, 45))
    for i, f in enumerate(fr):
        out.paste(f.resize((w, h), Image.LANCZOS), (i * (w + 4), 0))
    out.save(f'{dst}/{n}.webp', quality=82)
print(len(names), 'strips')
