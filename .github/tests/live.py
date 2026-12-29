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
