"""Daily evidence discovery. No private data, paywall bypass or search scraping."""
from __future__ import annotations
import datetime as dt
import email.utils
import html
import json
import os
import re
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from zoneinfo import ZoneInfo
from pathlib import Path

BASE = "https://tanishqsingh.in/blogs/_api/"
AUDIENCE = "webfolio-blog-engine"
FEEDS = [
    ("PIB India", "https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=1", True),
    ("NOAA", "https://www.noaa.gov/rss.xml", True),
    ("USGS", "https://www.usgs.gov/news/feed", True),
    ("European Commission", "https://ec.europa.eu/commission/presscorner/api/rss?language=en", True),
    ("MIT News", "https://news.mit.edu/rss/feed", True),
    ("NASA", "https://www.nasa.gov/feed/", True),
    ("NASA Space Station", "https://www.nasa.gov/blogs/spacestation/feed/", True),
    ("NASA Science Voyager", "https://science.nasa.gov/blogs/voyager/feed/", True),
    ("European Space Agency", "https://www.esa.int/rssfeed/Our_Activities", True),
    ("GitHub Blog", "https://github.blog/feed/", True),
    ("Google Blog", "https://blog.google/rss/", True),
    ("Microsoft Research", "https://www.microsoft.com/en-us/research/feed/", True),
    ("Mozilla", "https://blog.mozilla.org/en/feed/", True),
    ("BBC Technology", "https://feeds.bbci.co.uk/news/technology/rss.xml", False),
    ("BBC Science", "https://feeds.bbci.co.uk/news/science_and_environment/rss.xml", False),
    ("BBC World", "https://feeds.bbci.co.uk/news/world/rss.xml", False),
    ("The Indian Express", "https://indianexpress.com/section/technology/feed/", False),
    ("The Indian Express", "https://indianexpress.com/section/india/feed/", False),
    ("TechCrunch", "https://techcrunch.com/feed/", False),
    ("Ars Technica", "https://feeds.arstechnica.com/arstechnica/index", False),
    ("The Guardian Science", "https://www.theguardian.com/science/rss", False),
    ("The Guardian Technology", "https://www.theguardian.com/technology/rss", False),
    ("Space.com", "https://www.space.com/feeds/all", False),
    ("Economic Times Science", "https://economictimes.indiatimes.com/science/rssfeeds/39872847.cms", False),
]
TREND_FEEDS = ["https://trends.google.com/trending/rss?geo=IN","https://trends.google.com/trending/rss?geo=US","https://trends.google.com/trending/rss?geo=GB"]
STOP = set("a an as at be by for from has how in into is it its of on or our says that the this to was what when where which who why will with you your new latest launches launched launch first unveils announces announced today update updates report reports company india world technology tech research study news".split())
BLOCK = re.compile(r"\b(election|war|attack|shooting|killed|death|terror|vaccine|diagnosis|treatment|disease|medical|suicide|rape|murder|alleged|lawsuit|stock|stocks|shares|rate cut|interest rate|crypto|earthquake|casualties|court|arrest|bomb|missile|exploit|vulnerability|ransomware|bankruptcy|scandal|fraud|fire|crash)\b", re.I)
NOW = dt.datetime.now(dt.timezone.utc)
class Text(HTMLParser):
    def __init__(self): super().__init__(convert_charrefs=True); self.parts=[];self.skip=0
    def handle_starttag(self, tag, attrs):
        if tag in {"script","style","noscript","svg","nav","footer","header"}: self.skip+=1
        if not self.skip and tag in {"p","div","li","br","h1","h2","h3"}: self.parts.append(" ")
    def handle_endtag(self, tag):
        if tag in {"script","style","noscript","svg","nav","footer","header"} and self.skip: self.skip-=1
        if not self.skip and tag in {"p","div","li"}:self.parts.append(" ")
    def handle_data(self, data):
        if not self.skip:self.parts.append(data)
def plain(s):
    p=Text();p.feed(s or "");return re.sub(r"\s+"," ",html.unescape(" ".join(p.parts))).strip()
def fetch(url, limit=1_500_000, timeout=18):
    if urllib.parse.urlsplit(url).scheme!="https": raise ValueError("Only HTTPS")
    req=urllib.request.Request(url,headers={"User-Agent":"WebFolioInsights/1.0 (+https://tanishqsingh.in/blogs/editorial/)","Accept":"application/rss+xml, application/atom+xml, application/xml, text/xml, text/html, application/json"})
    with urllib.request.urlopen(req,timeout=timeout) as r:
        if urllib.parse.urlsplit(r.geturl()).scheme!="https":raise ValueError("Non-HTTPS redirect")
        data=r.read(limit+1)
        if len(data)>limit:raise ValueError("Response exceeds limit")
        return data, r.geturl()
def local(tag): return tag.split("}")[-1].lower()
def field(node,*names):
    for name in names:
        for child in node:
            if local(child.tag)==name:
                return "".join(child.itertext())
    return ""
def article_date(s):
    try:d=email.utils.parsedate_to_datetime(s)
    except Exception:
        try:d=dt.datetime.fromisoformat(s.replace("Z","+00:00"))
        except Exception:return None
    return d.replace(tzinfo=dt.timezone.utc) if d.tzinfo is None else d
def tokens(s):return {w for w in re.findall(r"[a-z0-9]{3,}",s.lower()) if w not in STOP}
def domain(url):
    return urllib.parse.urlsplit(url).hostname.lower().removeprefix("www.")
def sources(feed):
    publisher,url,primary=feed
    try:
        data,_=fetch(url);root=ET.fromstring(data);out=[]
        for node in root.iter():
            if local(node.tag) not in {"item","entry"}:continue
            title=plain(field(node,"title"));link=field(node,"link")
            if not link:
                link=next((c.get("href","") for c in node if local(c.tag)=="link" and c.get("rel","alternate")=="alternate"),"")
            desc=plain(field(node,"description","summary","encoded","content"))
            date=article_date(field(node,"pubdate","published","updated","date"))
            if not title or not link.startswith("https://") or not date or not desc or BLOCK.search(title):continue
            if not dt.timedelta(hours=-1)<=NOW-date<=dt.timedelta(days=7):continue
            out.append(dict(title=title[:300],url=link,publisher=publisher,date=date.date().isoformat(),text=desc[:1800],primary=primary))
        print(f"{publisher}: {len(out)} recent candidates",file=sys.stderr);return out[:30]
    except Exception as e:
        print(f"{publisher}: feed unavailable ({type(e).__name__})",file=sys.stderr);return []
def trend_titles(url):
    try:
        data,_=fetch(url);root=ET.fromstring(data)
        return [plain(field(i,"title")) for i in root.iter() if local(i.tag)=="item"][:30]
    except Exception:return []
def discover_gdelt(phrase):
    # Discovery only. No GDELT snippets used as factual evidence.
    try:
        q=urllib.parse.urlencode({"query":'"'+phrase[:100].replace('"','')+'"',"mode":"ArtList","maxrecords":20,"format":"json","timespan":"3d"})
        data,_=fetch("https://api.gdeltproject.org/api/v2/doc/doc?"+q,limit=300000,timeout=12)
        return len(json.loads(data).get("articles",[]))
    except Exception:return 0
def match(a,b):
    ta,tb=tokens(a["title"]),tokens(b["title"]);shared=ta&tb
    return len(shared)>=2 and len(shared)/max(1,min(len(ta),len(tb)))>=.4
def retrieve(s):
    # RSS summaries are public discovery excerpts, not complete article bodies.
    # Retrieve the linked page only for a primary publisher; never bypass a paywall.
    try:
        data,final=fetch(s["url"],limit=1_200_000,timeout=12)
        if s["primary"] and domain(final)==domain(s["url"]):
            content=data.decode("utf-8",errors="replace")
            match=re.search(r"<article\b[^>]*>(.*?)</article>",content,re.S|re.I)
            if not match:match=re.search(r"<main\b[^>]*>(.*?)</main>",content,re.S|re.I)
            if match:
                body=plain(match.group(1))
                if len(body)>250:s["text"]=(s["text"]+" "+body)[:3200]
        # Independent sources: use only their provided RSS excerpts.
        s["url"]=final
        if len(s["text"])<100:return None
        return s
    except Exception:return None
def choose(recent=()):
    used={url for item in recent for url in item.get("sourceURLs",[])}
    with ThreadPoolExecutor(max_workers=8) as p:
        news=[s for batch in p.map(sources,FEEDS) for s in batch]
        trends=[t for batch in p.map(trend_titles,TREND_FEEDS) for t in batch]
    trend_tokens=[tokens(t) for t in trends]
    candidates=[]
    for a in news:
        if not a["primary"] or a["url"] in used or any(match(a,t) for t in recent):continue
        matches=[b for b in news if not b["primary"] and b["url"] not in used and domain(a["url"])!=domain(b["url"]) and match(a,b)]
        if not matches:continue
        fresh=max(0,7-(NOW.date()-dt.date.fromisoformat(a["date"])).days)
        popularity=max([len(tokens(a["title"])&t) for t in trend_tokens] or [0])
        candidates.append((len(matches)*3+fresh+popularity*2,a,matches))
    candidates.sort(key=lambda row:row[0],reverse=True)
    for _,a,matches in candidates[:15]:
        # Get independent corroboration, plus the primary source.
        group=[a]+matches[:4]
        with ThreadPoolExecutor(max_workers=5) as p: selected=[s for s in p.map(retrieve,group) if s]
        selected=[s for s in selected if s["url"] not in used]
        if len(selected)>=2 and any(s["primary"] for s in selected) and any(not s["primary"] for s in selected):
            phrase=" ".join(sorted(tokens(a["title"]))[:4]);coverage=discover_gdelt(phrase) if phrase else 0
            print(f"Selected: {a['title']} (GDELT discovery matches: {coverage})",file=sys.stderr)
            return selected
    print(f"Evidence discovery exhausted {len(candidates)} candidate groups; no verified pair.",file=sys.stderr)
    return []
def api(action, payload):
    url=os.environ["ACTIONS_ID_TOKEN_REQUEST_URL"]
    url+=("&" if "?" in url else "?")+"audience="+urllib.parse.quote(AUDIENCE)
    req=urllib.request.Request(url,headers={"Authorization":"Bearer "+os.environ["ACTIONS_ID_TOKEN_REQUEST_TOKEN"]})
    with urllib.request.urlopen(req,timeout=25) as r: jwt=json.load(r)["value"]
    req=urllib.request.Request(BASE+action,data=json.dumps(payload).encode(),headers={"Authorization":"Bearer "+jwt,"Content-Type":"application/json","User-Agent":"WebFolioInsights/1.0"},method="POST")
    with urllib.request.urlopen(req,timeout=150) as r:return json.load(r)
def summary(text):
    print(text)
    if os.getenv("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"],"a",encoding="utf-8") as f:f.write(text+"\n")
def draft_summary(draft):
    if "error" in draft:raise ValueError(draft["error"])
    byid={s["id"]:s for s in draft["sources"]}
    def cites(ids):return " ".join(f"[{byid[i]['publisher']}]({byid[i]['url']})" for i in ids)
    lines=["# Editorial draft: "+draft["title"],"Date: "+draft["date"],"Status: pending editorial approval",draft["description"]+" "+cites(draft["intro_sources"])]
    for s in draft["sections"]:
        lines+=["## "+s["heading"]]+[p["text"]+" "+cites(p["sources"]) for p in s["paragraphs"]]
    lines+=["## Review",draft["review"]["reason"],"Review all source links and claims, then use the manual workflow with action=publish and draft_date="+draft["date"]+".", "## Sources"]+[f"- [{s['title']}]({s['url']}) — {s['publisher']} ({s['date']})" for s in draft["sources"]]
    summary("\n\n".join(lines))
def main():
    action=sys.argv[1] if len(sys.argv)>1 else "generate"
    if action=="approved-release":
        if os.getenv("GITHUB_EVENT_NAME")!="push":raise ValueError("Release requires an explicit approval commit")
        approval=json.loads(Path(__file__).with_name("editorial-approval.json").read_text())
        if approval.get("approved") is not True:raise ValueError("Missing approval")
        summary("# Editorial release result\n"+json.dumps(api("publish",{"date":approval["date"],"editorial":approval}),indent=2));return
    if action=="publish":
        date=sys.argv[2] if len(sys.argv)>2 else ""
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}(?:T(?:07|15|23))?",date):raise ValueError("Provide approved draft date")
        summary("# Publishing result\n"+json.dumps(api("publish",{"date":date}),indent=2));return
    if action=="review":
        date=sys.argv[2] if len(sys.argv)>2 else ""
        draft_summary(api("draft",{"date":date}));return
    # One-time reviewed evidence packet for first deployment; never used by scheduled runs.
    seed=Path(__file__).with_name("bootstrap-evidence.json")
    today=dt.datetime.now(ZoneInfo("Asia/Kolkata")).date().isoformat()
    chosen=[]
    if os.getenv("GITHUB_EVENT_NAME")=="push" and seed.exists():
        packet=json.loads(seed.read_text())
        if packet.get("date")==today:
            chosen=packet["sources"]
            print("Using one-time source-checked bootstrap evidence packet.",file=sys.stderr)
    if not chosen:chosen=choose(api("recent",{}))
    if not chosen:
        summary("# No article generated\nNo recent primary/independent source pair met the evidence threshold. Nothing was published. This is intentional.");print("::warning::Scheduled publication skipped: insufficient corroborated evidence.");return
    try:draft=api("generate",{"sources":chosen,"autoPublish":os.getenv("GITHUB_EVENT_NAME")=="schedule"})
    except urllib.error.HTTPError as e:
        message=e.read(2048).decode(errors="replace")
        summary("# Draft rejected or unavailable\n"+message)
        if e.code==422:return
        raise
    if "publication" in draft:
        summary("# Scheduled publishing result\n"+json.dumps(draft["publication"],indent=2))
    else:draft_summary(draft)
if __name__=="__main__":main()
