from urllib.request import urlopen,Request
from urllib.parse import urljoin
from lxml import html,etree
from datetime import datetime,timezone,timedelta
from email.utils import parsedate_to_datetime
base='https://tanishqsingh.in/'
def get(path):
    url=urljoin(base,path)
    assert url.startswith(base)
    with urlopen(Request(url,headers={'User-Agent':'WebFolio uptime check'}),timeout=25) as r:
        assert r.status==200 and r.url==url,url
        print(path, r.status,flush=True)
        return r.read()
for loc in etree.fromstring(get('seo/sitemap-pages.xml')).xpath('//*[local-name()="loc"]/text()'):
    assert html.fromstring(get(loc)).xpath('//link[@rel="canonical"]/@href')==[loc]
for path in ['sitemap.xml','seo/sitemap-images.xml','blogs/sitemap.xml']: etree.fromstring(get(path))
feed=etree.fromstring(get('blogs/feed.xml'))
item=feed.find('channel/item')
assert datetime.now(timezone.utc)-parsedate_to_datetime(item.findtext('pubDate')) < timedelta(hours=10)
url=item.findtext('link')
assert url.encode() in get('llms.txt') and url.encode() in get('llms-full.txt')
for page,cls in [('blogs/','blog-card-cover'),(url,'blog-hero-cover')]:
    src=html.fromstring(get(page)).xpath('//img[@class=$cls]/@src',cls=cls)[0]
    assert get(src)[8:12]==b'WEBP'
# Allow brief delays at the slot boundary. Confirm real article-specific images.
import json
health=json.loads(get('blogs/health'))
assert health['ready']>=9 and health['coverReady']>=3,health
assert health['coverFallbackReady'] and not health['publishedMissingCovers'],health
assert 'editorial-fallback' not in src,src
recent=feed.findall('channel/item')[:3]
assert len({entry.findtext('link') for entry in recent})==3
for entry in recent:
    page=html.fromstring(get(entry.findtext('link')))
    post=next(json.loads(x) for x in page.xpath('//script[@type="application/ld+json"]/text()') if json.loads(x).get('@type')=='BlogPosting')
    assert post['citation'] and all(link.startswith('https://') for link in post['citation'])
    assert page.xpath('//a[@class="blog-source"]/@href')
    assert post['image'].startswith(base+'blogs/covers/')
    assert get(post['image'])[8:12]==b'WEBP'
    assert 1500<=sum(len((p.text or "").split()) for p in page.xpath("//section/p"))<=2500
