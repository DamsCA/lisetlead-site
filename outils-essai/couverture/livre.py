"""Deux petits livres faits comme les notres : une couverture sans un mot, puis du texte."""
import struct, sys, zipfile, zlib

L, H = 600, 900
ligne = b"\0" + bytes((38, 34, 30)) * L
def bloc(t, d): return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
IMAGE = b"\x89PNG\r\n\x1a\n" + bloc(b"IHDR", struct.pack(">IIBBBBB", L, H, 8, 2, 0, 0, 0)) + bloc(b"IDAT", zlib.compress(ligne * H)) + bloc(b"IEND", b"")
PAGE = '<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="fr" lang="fr"><head><meta charset="utf-8"/><title>{t}</title></head><body>{c}</body></html>'
for nom, titre in (("a", "Le carnet de Marie"), ("b", "Le jardin de Paul")):
    texte = "".join(f"<p>{x}</p>" for x in ["Chaque matin, une phrase est écrite dans le carnet.", "Elle tient en dix mots, pas un de plus.", "Au bout d'un mois, le carnet compte trente phrases."] * 12)
    f = {
        "META-INF/container.xml": '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="O/c.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
        "O/c.opf": f'<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="u" xml:lang="fr"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="u">urn:essai:{nom}</dc:identifier><dc:title>{titre}</dc:title><dc:creator>Essai</dc:creator><dc:language>fr</dc:language><meta property="dcterms:modified">2026-12-24T00:00:00Z</meta><meta name="cover" content="i"/></metadata><manifest><item id="i" href="i.png" media-type="image/png" properties="cover-image"/><item id="c" href="c.xhtml" media-type="application/xhtml+xml"/><item id="t" href="t.xhtml" media-type="application/xhtml+xml"/><item id="n" href="n.xhtml" media-type="application/xhtml+xml" properties="nav"/></manifest><spine><itemref idref="c"/><itemref idref="t"/></spine></package>',
        "O/n.xhtml": PAGE.format(t="Sommaire", c='<nav xmlns:epub="http://www.idpf.org/2007/ops" epub:type="toc"><ol><li><a href="t.xhtml">Le carnet</a></li></ol></nav>'),
        "O/c.xhtml": PAGE.format(t=titre, c='<div><img src="i.png" alt="Couverture"/></div>'),
        "O/t.xhtml": PAGE.format(t=titre, c=f"<h1>{titre}</h1>{texte}"),
        "O/i.png": IMAGE,
    }
    with zipfile.ZipFile(f"{sys.argv[1]}/essai-{nom}.epub", "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("mimetype", "application/epub+zip", zipfile.ZIP_STORED)
        for k, v in f.items(): z.writestr(k, v)
