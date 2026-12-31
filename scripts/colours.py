"""Compares what is on the screen with the palette of the brief. Usage: python scripts/colours.py x0,y0,x1,y1=name ... (on shots/field.png)"""
import sys
from PIL import Image
im = Image.open('shots/field.png').convert('RGB')
for a in sys.argv[1:]:
    box, name = a.split('=')
    px = sorted(im.crop(tuple(map(int, box.split(',')))).getdata(), key=sum)
    mid = [sum(p[k] for p in px[len(px)//4:3*len(px)//4]) // (len(px)//2) for k in range(3)]
    print(f'{name:14} #{mid[0]:02X}{mid[1]:02X}{mid[2]:02X}  {mid}')
