from pathlib import Path
from urllib.parse import urljoin,urlsplit
from lxml import html,etree
import json
base='https://tanishqsingh.in/'
for f in ['sitemap.xml','seo/sitemap-images.xml','seo/sitemap-pages.xml']:
    etree.parse(f)
urls=etree.parse('seo/sitemap-pages.xml').xpath('//*[local-name()="loc"]/text()')
assert len(set(urls))==len(urls)==9
def local(url):
    path=urlsplit(url).path
    return Path(path.lstrip('/')+('index.html' if path.endswith('/') else ''))
docs={url:html.fromstring(local(url).read_text()) for url in urls}
for url,d in docs.items():
    assert d.xpath('//link[@rel="canonical"]/@href')==[url],url
    assert len(d.xpath('//h1'))==1,url
    assert len(d.xpath('//meta[@name="description"]'))==1,url
    assert local(d.xpath('//meta[@property="og:image"]/@content')[0]).exists()
    assert d.xpath('//script[@type="application/ld+json"]')
    for ld in d.xpath('//script[@type="application/ld+json"]/text()'): json.loads(ld)
    for img in d.xpath('//img'): assert all(a in img.attrib for a in ('alt','width','height')),url
    for link in d.xpath('//@href|//@src'):
        target=urljoin(url,link)
        if not target.startswith(base) or target.startswith(base+'blogs'): continue
        file=local(target)
        if not file.exists(): raise AssertionError((url,link))
        page,_,anchor=target.partition('#')
        if anchor and page in docs and not docs[page].xpath('//*[@id=$a]',a=anchor):raise AssertionError((url,link))
print('Checked',len(urls),'pages')
