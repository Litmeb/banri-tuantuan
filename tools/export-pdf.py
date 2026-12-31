from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.lib.utils import ImageReader
from pypdf import PdfReader
root=Path(__file__).resolve().parent.parent
out=root/'开题材料'/'伴日团团_开题报告预览.pdf'
pdf=canvas.Canvas(str(out),pagesize=(960,540))
pdf.setTitle('伴日·团团 开题报告（方案预览）')
for i in range(1,10):
    pdf.drawImage(ImageReader(str(root/'.build'/'slides'/f'slide-{i}.png')),0,0,960,540)
    pdf.showPage()
pdf.save()
assert len(PdfReader(str(out)).pages)==9
print('PDF preview: 9 pages.')
