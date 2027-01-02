"""Daily evidence discovery. No private data, paywall bypass or search scraping."""
from __future__ import annotations
import datetime as dt
import email.utils
import html
import importlib
import inspect
import pydoc
import json
import os
import re
import sys
import time
import urllib.error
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
    ("RBI", "https://www.rbi.org.in/pressreleases_rss.xml", True),
    ("OpenAI", "https://openai.com/news/rss.xml", True),
    ("Cloudflare", "https://blog.cloudflare.com/rss/", True),
    ("Microsoft Security", "https://www.microsoft.com/en-us/security/blog/feed/", True),
    ("CISA", "https://www.cisa.gov/cybersecurity-advisories/all.xml", True),
    ("AWS", "https://aws.amazon.com/about-aws/whats-new/recent/feed/", True),
    ("Google Cloud", "https://status.cloud.google.com/feed.atom", True),
    ("BleepingComputer", "https://www.bleepingcomputer.com/feed/", False),
    ("SecurityWeek", "https://www.securityweek.com/feed/", False),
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
    ("BBC Business", "https://feeds.bbci.co.uk/news/business/rss.xml", False),
    ("The Guardian Business", "https://www.theguardian.com/business/rss", False),
    ("The Verge", "https://www.theverge.com/rss/index.xml", False),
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
FEEDS += [
    ("Business Standard Finance", "https://www.business-standard.com/rss/finance-103.rss", False),
    ("Business Standard Markets", "https://www.business-standard.com/rss/markets/stock-market-news-10618.rss", False),
    ("Business Standard Commodities", "https://www.business-standard.com/rss/markets/commodities-10608.rss", False),
    ("Business Standard Economy", "https://www.business-standard.com/rss/economy-102.rss", False),
    ("BBC India", "https://feeds.bbci.co.uk/news/world/asia/india/rss.xml", False),
    ("BBC Politics", "https://feeds.bbci.co.uk/news/politics/rss.xml", False),
    ("The Guardian World", "https://www.theguardian.com/world/rss", False),
    ("The Guardian US", "https://www.theguardian.com/us-news/rss", False),
    ("The Indian Express Business", "https://indianexpress.com/section/business/feed/", False),
    ("The Indian Express World", "https://indianexpress.com/section/world/feed/", False),
    ("The Indian Express Education", "https://indianexpress.com/section/education/feed/", False),
    ("Federal Reserve", "https://www.federalreserve.gov/feeds/press_all.xml", True),
    ("US Treasury", "https://home.treasury.gov/news/press-releases/rss", True),
    ("Apple Newsroom", "https://www.apple.com/newsroom/rss-feed.rss", True),
    ("MacRumors", "https://www.macrumors.com/macrumors.xml", False),
    ("9to5Mac", "https://9to5mac.com/feed/", False),
    ("US Bureau of Labor Statistics", "https://www.bls.gov/feed/bls_latest.rss", True),
    ("FTC", "https://www.ftc.gov/news-events/news/press-releases/rss", True),
    ("UN News", "https://news.un.org/feed/subscribe/en/news/all/rss.xml", False),
    ("World Bank", "https://www.worldbank.org/en/news/all?format=rss", True),
    ("Ars Technica", "https://arstechnica.com/feed/", False),
]
TREND_FEEDS = ["https://trends.google.com/trending/rss?geo=IN","https://trends.google.com/trending/rss?geo=US","https://trends.google.com/trending/rss?geo=GB"]
STOP = set("a an as at be by for from has how in into is it its of on or our says that the this to was what when where which who why will with you your new latest launches launched launch first unveils announces announced today update updates report reports company india world technology tech research study news year years review roundup round latest highlights recap look looking back update today weekly daily month annual best top biggest major events event story stories".split())
BLOCK = re.compile(r"\b(war|shooting|killed|death|terror|vaccine|diagnosis|treatment|disease|medical|suicide|rape|murder|alleged|lawsuit|earthquake|casualties|arrest|bomb|missile|fire|crash)\b", re.I)
SENSITIVE=re.compile(r"\b(bank|banking|fraud|breach|attack|ransomware|hacking|hacked|leak|cyberattacks?|cybersecurity incident|cyber emergency|crypto|vulnerability|exploit|stock|shares)\b",re.I)
DISCOVERED=[]
NEWS=[]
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
def tokens(s):return {w for w in re.findall(r"[a-z0-9]{3,}",s.lower()) if w not in STOP and not w.isdigit()}
def domain(url):
    h=(urllib.parse.urlsplit(url).hostname or "").lower().removeprefix("www.")
    if h in {"bbc.co.uk","bbc.com","feeds.bbci.co.uk"}:return "bbc.com"
    if h in {"feeds.arstechnica.com","arstechnica.com"}:return "arstechnica.com"
    return h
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
def event_words(item):
    aliases={"hacked":"breach","leak":"breach","leaked":"breach","hacking":"breach","outages":"outage","disruption":"outage","restores":"restore","restored":"restore","rbi":"reservebank","launches":"release","releases":"release"}
    title=re.sub(r"reserve bank of india","reservebank",item["title"],flags=re.I)
    title=re.sub(r"\bcyber(?:security|attacks?)?\b","cyber",title,flags=re.I)
    return {aliases.get(w,w) for w in tokens(title)}
def match(a,b):
    ta,tb=event_words(a),event_words(b);shared=ta&tb
    return len(shared)>=2 and len(shared)/max(1,min(len(ta),len(tb)))>=.38 and bool(shared-{"bank","breach","data","release","outage","service","users","security","restore","access","global"})
# Check dated public notices only while independently reported. A live update
# must carry its own date. A retrieval timestamp is not an event date.
BULLETINS=[
    ("Wyoming Enterprise Technology Services","https://ets.wyo.gov/cybersecurity/2026-cyber-incident-update","State of Wyoming Cybersecurity Incident Notice",r"Latest Updates (\w+ \d+, \d{4})",("State of Wyoming Cybersecurity Incident Notice","Information & Safety Guidance for Wyoming Residents"))
]
def official_notices(news):
    for publisher,url,title,pattern,anchors in BULLETINS:
        if len({domain(s["url"]) for s in news if not s["primary"] and "wyoming" in tokens(s["title"]) and match(s,{"title":title})})<2:continue
        try:
            raw,final=fetch(url,timeout=12)
            if final!=url:continue
            body=plain(raw.decode("utf8","replace"))
            m=re.search(pattern,body)
            if not m or not all(t in body for t in anchors):continue
            stamp=dt.datetime.strptime(m[1],"%B %d, %Y").date()
            if not 0<=(NOW.date()-stamp).days<=3:continue
            opening=body[body.index(anchors[0]):].split("Affected Services & Where to Get Help")[0][:3200]
            guidance=body[body.index(anchors[1]):].split("FAQ")[0][:1800]
            services=body.split("Affected Services & Where to Get Help",1)[-1].split(anchors[1])[0]
            extracts=[]
            for start,end in [("General Public Inquiries","Military Benefits"),("Additional Information for Business Filers","Agencies may submit rules"),("Claim for Wages :","Wy Quality Counts Grant and Scholarship Applications :")]:
                if start in services:
                    segment=services[services.index(start):].split(end)[0][:2460]
                    extracts.append(re.sub(r"\S+@\S+|(?:\(\d{3}\) |\d{3}-)\d{3}-\d{4}","[contact omitted]",segment))
            summary=opening+" "+guidance+" "+" ".join(extracts)
            if len(summary)<1600:continue
            yield dict(title=title,publisher=publisher,date=stamp.isoformat(),url=url,text=summary,primary=True,bulletin=True)
        except (OSError,ValueError,TimeoutError):continue

def trusted_excerpt(item):
    # Only use text actually in a publisher's own public RSS. Never attempt
    # to get around restrictions on the corresponding linked article.
    if item.get("primary") or not any(not primary and p==item["publisher"] and domain(u)==domain(item["url"]) for p,u,primary in FEEDS):return None
    excerpt=re.sub(r"\s+The post .* appeared first on .*","",item["text"]).strip()
    if len(excerpt)<100 or BLOCK.search(item["title"]):return None
    return dict(item,text=item["title"]+". "+excerpt,rss_only=True)

def retrieve(s):
    if s.get("bulletin") and any(s["url"]==row[1] for row in BULLETINS):return s
    if s.get("primary") is False:
        excerpt=trusted_excerpt(s)
        if excerpt and len(excerpt["text"])>=180:return excerpt

    # RSS summaries are public discovery excerpts, not complete article bodies.
    # Retrieve the linked page only for a primary publisher; never bypass a paywall.
    try:
        data,final=fetch(s["url"],limit=1_200_000,timeout=12)
        if domain(final)!=domain(s["url"]):return None
        if s["primary"]:
            content=data.decode("utf-8",errors="replace")
            match=re.search(r"<article\b[^>]*>(.*?)</article>",content,re.S|re.I)
            if not match:match=re.search(r"<main\b[^>]*>(.*?)</main>",content,re.S|re.I)
            if match:
                body=plain(match.group(1))
                if len(body)>250:s["text"]=(s["text"]+" "+body)[:6500]
        # Independent sources: use only their provided RSS excerpts.
        s["url"]=final
        if len(s["text"])<(500 if s["primary"] else 210):return None
        return s
    except Exception:return None
def beat(title):
    t=title.lower()
    for label,pattern in [
        ("Cybersecurity",r"breach|ransomware|cyber|hacked|malware"),
        ("Banking & Finance",r"bank|credit card|loan|mortgage|investment|insurance"),
        ("Markets & Economy",r"gold|stock|market|inflation|trade|tariff|economy|interest rate"),
        ("Consumer Tech",r"iphone|android|ios|smartphone|macbook|gadget"),
        ("Software & Careers",r"developer|python|javascript|interview|career|programming|software"),
        ("AI & Technology",r"openai|anthropic|gemini|chatgpt|artificial intelligence|\bai\b"),
        ("Science & Innovation",r"space|nasa|science|research|climate|energy"),
        ("India News",r"india|delhi|mumbai|parliament"),
        ("World & Politics",r"policy|president|government|international|world"),
    ]:
        if re.search(pattern,t):return label
    return "Business & Innovation"

def choose(recent=()):
    used={url for item in recent for url in item.get("sourceURLs",[])}
    with ThreadPoolExecutor(max_workers=8) as p:
        news=[s for batch in p.map(sources,FEEDS) for s in batch]
        trends=[t for batch in p.map(trend_titles,TREND_FEEDS) for t in batch]
    news.extend(list(official_notices(news)))
    NEWS.extend(news)
    trend_tokens=[tokens(t) for t in trends]
    candidates=[]
    for a in news:
        if (NOW.date()-dt.date.fromisoformat(a["date"])).days>3:continue
        if (not a["primary"] and SENSITIVE.search(a["title"])) or a["url"] in used or any(match(a,t) for t in recent):continue
        matches=[b for b in news if not b["primary"] and b["url"] not in used and domain(a["url"])!=domain(b["url"]) and match(a,b) and (not a.get("bulletin") or "wyoming" in tokens(b["title"]))]
        if not matches:continue
        fresh=max(0,7-(NOW.date()-dt.date.fromisoformat(a["date"])).days)
        popularity=max([len(tokens(a["title"])&t) for t in trend_tokens] or [0])
        frequency=sum(beat(r.get("title",""))==beat(a["title"]) for r in recent[:9]); candidates.append((len(matches)*3+fresh+popularity*2+(8 if a.get("bulletin") else 0)-frequency*7+(4 if a["primary"] else 0),a,matches))
    candidates.sort(key=lambda row:row[0],reverse=True)
    for _,a,matches in candidates[:15]:
        # Get independent corroboration, plus the primary source.
        DISCOVERED.append(dict(title=a["title"],publisher=a["publisher"]))
        group=[a]+matches[:4]
        with ThreadPoolExecutor(max_workers=5) as p: selected=[s for s in p.map(retrieve,group) if s]
        selected=list({s["url"]:s for s in selected if s["url"] not in used and len(s["text"])>=(500 if s["primary"] else 180 if s.get("rss_only") else 210)}.values())
        if SENSITIVE.search(a["title"]) and (len({domain(s["url"]) for s in selected})<3 or not a["primary"]):continue
        if sum(len(s["text"]) for s in selected)<4200:continue
        if len(selected)>=2 and any(not s["primary"] for s in selected) and len({domain(s["url"]) for s in selected})>=2:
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
    with urllib.request.urlopen(req,timeout=300) as r:return json.load(r)
def summary(text):
    print(text)
    if os.getenv("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"],"a",encoding="utf-8") as f:f.write(text+"\n")
# Official documentation discovery: avoid recently used URLs and enforce durable topic uniqueness in D1.
DOC_INDEXES = [
    ("Git", "https://git-scm.com/docs", "git-scm.com", "/docs/git-"),
    ("Python", "https://docs.python.org/3/library/index.html", "docs.python.org", "/3/library/"),
    ("Python tutorials", "https://docs.python.org/3/tutorial/index.html", "docs.python.org", "/3/tutorial/"),
    ("MDN", "https://developer.mozilla.org/en-US/docs/Web", "developer.mozilla.org", "/en-US/docs/Web/"),
    ("Go", "https://go.dev/doc/", "go.dev", "/doc/"),
    ("Node.js", "https://nodejs.org/api/", "nodejs.org", "/api/"),
    ("PostgreSQL", "https://www.postgresql.org/docs/current/index.html", "www.postgresql.org", "/docs/current/"),
    ("Rust", "https://doc.rust-lang.org/book/", "doc.rust-lang.org", "/book/"),
    ("Docker", "https://docs.docker.com/", "docs.docker.com", "/"),
    ("Cloudflare", "https://developers.cloudflare.com/workers/", "developers.cloudflare.com", "/workers/"),
    ("GitHub", "https://docs.github.com/en", "docs.github.com", "/en/"),
    ("Consumer Financial Protection Bureau", "https://www.consumerfinance.gov/consumer-tools/", "www.consumerfinance.gov", "/consumer-tools/"),
    ("Federal Trade Commission", "https://consumer.ftc.gov/", "consumer.ftc.gov", "/articles/"),
    ("Investor.gov", "https://www.investor.gov/introduction-investing", "www.investor.gov", "/introduction-investing/"),
    ("Apple Support", "https://support.apple.com/", "support.apple.com", "/"),
    ("NASA", "https://www.nasa.gov/", "www.nasa.gov", "/"),
    ("US Bureau of Labor Statistics", "https://www.bls.gov/", "www.bls.gov", "/"),
    ("USA.gov", "https://www.usa.gov/", "www.usa.gov", "/"),
    ("CISA", "https://www.cisa.gov/secure-our-world", "www.cisa.gov", "/secure-our-world/"),
    ("US Department of Energy", "https://www.energy.gov/energysaver/energy-saver", "www.energy.gov", "/energysaver/"),
    ("UNESCO", "https://www.unesco.org/en", "www.unesco.org", "/en/"),
    ("International Labour Organization", "https://www.ilo.org/", "www.ilo.org", "/"),
    ("World Bank", "https://www.worldbank.org/en/home", "www.worldbank.org", "/en/"),
]
class Links(HTMLParser):
    def __init__(self):
        super().__init__(); self.links=[]
    def handle_starttag(self, tag, attrs):
        if tag=="a":
            url=dict(attrs).get("href")
            if url:self.links.append(url)
def official_links(index):
    publisher,url,host,prefix=index
    try:
        data,_=fetch(url,timeout=12)
        parser=Links();parser.feed(data.decode("utf-8",errors="replace"))
        out={}
        for href in parser.links:
            target=urllib.parse.urljoin(url,href)
            u=urllib.parse.urlsplit(target)
            if u.scheme=="https" and u.hostname==host and u.path.startswith(prefix) and not u.fragment:
                canonical=urllib.parse.urlunsplit((u.scheme,u.netloc,u.path,"",""))
                if canonical!=url:out[canonical]=publisher
        return list(out.items())
    except Exception as e:
        print(f"Official documentation index unavailable: {publisher} ({type(e).__name__})",file=sys.stderr)
        return []
# Rotate reader problems across publishers, including pages that indexes may
# bury. The linked page must be retrieved and substantiate the actual draft.
GUIDES = [
 ("https://support.apple.com/en-us/104984", "How to back up a Mac with Time Machine"),
 ("https://www.consumerfinance.gov/consumer-tools/credit-cards/", "How to compare credit card costs and benefits"),
 ("https://www.investor.gov/introduction-investing/investing-basics/glossary/diversification", "What diversification means and why it matters"),
 ("https://www.fdic.gov/resources/deposit-insurance/", "How deposit insurance protects eligible bank deposits"),
 ("https://consumer.ftc.gov/articles/how-recognize-and-avoid-phishing-scams", "How to spot and avoid phishing scams"),
 ("https://www.cisa.gov/secure-our-world/use-strong-passwords", "Why unique passwords matter and how a password manager helps"),
 ("https://www.nasa.gov/mission_pages/station/main/index.html", "What the international space station is used for"),
 ("https://www.usa.gov/passport", "How US passports work"),
 ("https://support.google.com/accounts/answer/185839", "How two-step verification protects your account"),
 ("https://www.bls.gov/cpi/questions-and-answers.htm", "What the consumer price index measures"),

 ("https://developers.cloudflare.com/cache/concepts/cache-control/", "How browser and edge caches interpret Cache-Control"),
 ("https://docs.docker.com/build/cache/optimize/", "How to stop small Dockerfile changes invalidating the build cache"),
 ("https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS", "Why a browser blocks an API call that works from a terminal"),
 ("https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/", "What a Kubernetes pod phase tells you about a stalled rollout"),
 ("https://docs.python.org/3/library/asyncio-task.html", "How Python tasks handle cancellation and timeouts"),
 ("https://www.postgresql.org/docs/current/using-explain.html", "How to read an EXPLAIN plan before changing a query"),
 ("https://docs.github.com/en/actions/reference/security/secure-use", "Practical security checks for a GitHub Actions workflow"),
 ("https://go.dev/doc/database/manage-connections", "How a Go service shares database connections"),
 ("https://developer.mozilla.org/en-US/docs/Web/Accessibility/Guides/Understanding_WCAG/Keyboard", "How to check whether a web form works with a keyboard"),
 ("https://git-scm.com/docs/git-worktree", "How to check out two Git branches at once with worktrees"),
 ("https://nodejs.org/api/stream.html", "What happens when a Node.js stream writes faster than its reader"),
 ("https://doc.rust-lang.org/book/ch04-02-references-and-borrowing.html", "How to read a Rust borrowing error and choose a fix"),
 ("https://developers.cloudflare.com/turnstile/get-started/server-side-validation/", "What happens after a Turnstile widget returns a token"),
 ("https://www.postgresql.org/docs/current/ddl-constraints.html", "Which data rules belong in a PostgreSQL constraint"),
 ("https://docs.docker.com/engine/storage/volumes/", "How to keep application data when replacing a Docker container"),
 ("https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API", "When a scrolling page needs an Intersection Observer"),
 ("https://learn.microsoft.com/en-us/azure/architecture/patterns/retry", "When should an application retry a failed request?"),
 ("https://kubernetes.io/docs/concepts/services-networking/service/", "How a Kubernetes Service finds a changing set of pods"),
 ("https://docs.python.org/3/library/logging.html", "How Python loggers and handlers decide what reaches a log file"),
 ("https://docs.github.com/en/actions/concepts/security/openid-connect", "How OpenID Connect replaces long-lived deployment credentials")
]
def rank_guides(options,recent,attempt):
    from collections import Counter
    frequency=Counter(domain(u) for row in recent[:15] for u in row.get("sourceURLs",[]) if u.startswith("https://"))
    if not options:return []
    pos=(int(NOW.timestamp()//3600)*7+attempt*3)%len(options)
    return sorted(options[pos:]+options[:pos],key=lambda row:frequency[domain(row[0])]+2*sum(bool(r.get("title")) and beat(r.get("title",""))==beat(dict(GUIDES).get(row[0],row[0])) for r in recent[:9]))

# Read direct supporting pages as well as the lead. Landing pages alone
# rarely contain enough evidence for a useful long-form feature.
def guide_evidence(url, title, page, used, limit=3):
    parser=Links();parser.feed(page)
    topic_words=tokens(title)
    ranked=[]
    for href in parser.links:
        target=urllib.parse.urljoin(url,href)
        u=urllib.parse.urlsplit(target)
        canonical=urllib.parse.urlunsplit((u.scheme,u.netloc,u.path,"",""))
        if u.scheme!="https" or u.hostname!=urllib.parse.urlsplit(url).hostname or canonical.rstrip("/")==url.rstrip("/") or canonical.rstrip("/") in used or BLOCK.search(canonical):continue
        path_words=tokens(urllib.parse.unquote(u.path).replace("-"," ").replace("_"," "))
        overlap=len(path_words & topic_words)
        if overlap:ranked.append((overlap,canonical))
    candidates=list(dict.fromkeys(u for _,u in sorted(ranked,reverse=True)))[:limit*3]
    def read(target):
        try:
            raw,final=fetch(target,timeout=10)
            if urllib.parse.urlsplit(final).hostname!=urllib.parse.urlsplit(url).hostname:return None
            page=raw.decode("utf-8",errors="replace")
            h=re.search(r"<h1\b[^>]*>(.*?)</h1>",page,re.S|re.I)
            body=re.search(r"<(?:article|main)\b[^>]*>(.*?)</(?:article|main)>",page,re.S|re.I)
            if not h or not body:return None
            heading=plain(h.group(1));evidence=plain(body.group(1))
            if len(evidence)<1800 or len(tokens(heading)&topic_words)<1:return None
            return dict(title=heading[:300],url=final,publisher=domain(final),date=NOW.date().isoformat()+" (retrieved)",text=evidence[:10000],primary=True)
        except Exception:return None
    with ThreadPoolExecutor(max_workers=3) as pool:
        results=[r for r in pool.map(read,candidates) if r]
    return list({r["url"]:r for r in results}.values())[:limit]

def choose_evergreen(used, recent=(), attempt=0):
    # Discover new reader questions, not a finite prewritten article catalog.
    used={x.removesuffix(".html").rstrip("/") for x in used}
    with ThreadPoolExecutor(max_workers=6) as pool:
        choices=dict(x for batch in pool.map(official_links,DOC_INDEXES) for x in batch)
    options=[(u,p) for u,p in choices.items() if u.removesuffix(".html").rstrip("/") not in used and not BLOCK.search(u)]
    # Rotate selection between slots, so dormant or inaccessible pages do not dominate.
    options.sort()
    if options:
        offset=int(NOW.timestamp()//3600)%len(options)
        options=options[offset:]+options[:offset]
    featured={u:t for u,t in GUIDES if u.removesuffix(".html").rstrip("/") not in used}
    preferred=rank_guides([(u,domain(u)) for u in featured],recent,attempt)
    options=rank_guides(options,recent,attempt)
    # Interleave open discovery with the curated reader questions.
    from itertools import zip_longest
    ordered=[item for pair in zip_longest(preferred[:12],options[:12]) for item in pair if item is not None]
    # A long-lived publication eventually sees the same authoritative pages
    # again. If fresh discovery is exhausted, select a genuinely different,
    # substantial question from a source's own section rather than recycle a
    # previous article. D1 still rejects duplicate topic keys for all time.
    revisitable=rank_guides([(u,p) for u,p in choices.items() if u.removesuffix(".html").rstrip("/") in used and not BLOCK.search(u)],recent,attempt)
    ordered+=revisitable[:8]
    for url,publisher in ordered:
        try:
            raw,final=fetch(url,timeout=10)
            if domain(final)!=domain(url):continue
            page=raw.decode("utf-8",errors="replace")
            h=re.search(r"<h1\b[^>]*>(.*?)</h1>",page,re.S|re.I)
            if not h:continue
            title=plain(h.group(1))
            body=re.search(r"<(?:article|main)\b[^>]*>(.*?)</(?:article|main)>",page,re.S|re.I)
            evidence=plain(body.group(1) if body else page)
            if len(evidence)<(2000 if url in featured else 5400) or len(title)<3 or BLOCK.search(title):continue
            reused=final.removesuffix(".html").rstrip("/") in used
            topic=featured.get(url,title)
            if reused:
                fragment=body.group(1) if body else page
                chunks=list(re.finditer(r"<h[23]\b[^>]*>(.*?)</h[23]>",fragment,re.S|re.I))
                questions=[]
                for i,h in enumerate(chunks):
                    heading=plain(h.group(1))
                    section=plain(fragment[h.end():chunks[i+1].start() if i+1<len(chunks) else len(fragment)])
                    if not 15<=len(heading)<=100 or len(section)<3500 or BLOCK.search(heading) or re.search(r"API documentation|related|overview|introduction|references|examples|navigation",heading,re.I):continue
                    candidate=(heading+" — "+title)[:180]
                    if any(match({"title":candidate},r) for r in recent):continue
                    questions.append((candidate,section))
                if not questions:continue
                topic,section=questions[(int(NOW.timestamp()//3600)+attempt)%len(questions)]
                evidence=section+" "+evidence
            lead=dict(title=title[:300],readerTopic=topic[:180],url=final,publisher=publisher,date=NOW.date().isoformat()+" (retrieved)",text=evidence[:12000],primary=True)
            corroborating=guide_evidence(final,topic,body.group(1) if body else page,used)
            if len(evidence)<5400 and not corroborating:continue
            return [lead]+[x for x in corroborating if x["url"]!=lead["url"]]
        except Exception:continue
    return []
# A network-independent evidence source: the installed CPython standard library's
# own documentation and signatures. These are not prewritten articles.
def local_documentation(used_topics):
    modules = ["pathlib","argparse","collections","itertools","functools","statistics",
               "datetime","calendar","enum","dataclasses","csv","json","textwrap",
               "string","difflib","heapq","bisect","decimal","fractions","operator",
               "math","re","glob","fnmatch","shutil","tempfile","copy","types",
               "contextlib","typing","pprint","timeit","traceback","unittest",
               "logging","configparser","tomllib","urllib.parse","html","ipaddress",
               "queue","concurrent.futures","array","numbers","struct","codecs",
               "unicodedata","base64","binascii","gzip","zipfile","tarfile"]
    topics=[]
    for name in modules:
        try:
            module=importlib.import_module(name)
            url="https://docs.python.org/3/library/"+name+".html"
            doc=inspect.getdoc(module) or ""
            for symbol, value in vars(module).items():
                if symbol.startswith("_") or not (inspect.isfunction(value) or inspect.isclass(value) or inspect.isbuiltin(value)):continue
                if getattr(value,"__module__",name) not in (name, "_"+name):continue
                detail=inspect.getdoc(value) or ""
                if len(detail)<350:continue
                topic=name+"."+symbol+" in Python: practical usage and examples"
                key=url+"#"+re.sub(r"[^a-z0-9]+","-",topic.lower()).strip("-")[:90].rstrip("-")
                if key in used_topics:continue
                try:documentation=pydoc.render_doc(value,renderer=pydoc.plaintext)
                except Exception:documentation=detail
                text=(f"Official CPython {sys.version_info.major}.{sys.version_info.minor} standard library documentation. Module: {name}. Symbol: {symbol}.\n"+detail+"\n"+documentation+"\nModule context: "+doc)[:12000]
                if len(text)>1400:topics.append((topic, url, text))
        except Exception:continue
    if not topics:return [],None
    topics.sort(key=lambda item:item[0])
    topic,url,text=topics[int(NOW.timestamp()//3600)%len(topics)]
    return [dict(title=topic,url=url,publisher="Python standard library documentation",date=NOW.date().isoformat()+" (retrieved)",text=text,primary=True)],topic

def retry_api(action,payload):
    for i in range(3):
        try:return api(action,payload)
        except urllib.error.HTTPError as e:
            if e.code not in (429,500,502,503,504) or i==2:raise
        except (urllib.error.URLError,TimeoutError):
            if i==2:raise
        time.sleep(5*(i+1))
def attempt_ai(state,prefer_news=True):
    """Optional news and fresh-documentation path. A rejection never consumes the case inventory."""
    try:
        discovery=state.get("discoveryRemaining",2)
        use_news=prefer_news
        evidence=choose(state["recent"]) if use_news else []
        evergreen=not bool(evidence)
        topic=None
        if evergreen:
            evidence=choose_evergreen(state["usedURLs"],state["recent"],state.get("attemptsRemaining",0))
            
        if not evidence:
            summary("::warning::No qualifying evidence from external discovery; will retry with diverse verified evidence.")
            return False
        topic=evidence[0].pop("readerTopic",None) or topic
        summary("Evidence candidates: "+", ".join(domain(s["url"]) for s in evidence))
        result=api("fill",{"sources":evidence,"evergreen":evergreen,**({"topic":topic} if topic else {})})
        summary("# Evidence-led generation\n"+json.dumps(result,indent=2))
        return result.get("prepared") is True
    except Exception as e:
        message=e.read(1024).decode(errors="replace") if isinstance(e,urllib.error.HTTPError) else str(e)
        summary("::warning::Optional AI draft rejected or unavailable: "+message)
        return False

def inspect_source(url):
    import hashlib
    try:
        data,_=fetch(url,2_000_000,10)
        raw=data.decode("utf-8","replace")
        match=re.search(r"<(?:main|article)\b[^>]*>(.*?)</(?:main|article)>",raw,re.S|re.I)
        content=plain(match.group(1) if match else raw)
        return dict(url=url,status=200,digest=hashlib.sha256(content.encode()).hexdigest())
    except urllib.error.HTTPError as e:return dict(url=url,status=e.code,digest="")
    except Exception:return dict(url=url,status=0,digest="")

def maintain(allow_revision=True):
    work=retry_api("maintenance",{})
    with ThreadPoolExecutor(max_workers=4) as workers:
        links=list(workers.map(inspect_source,work["urls"]))
    report=retry_api("monitor",dict(links=links,due=work["due"],candidates=DISCOVERED[:10]))
    summary("Source monitoring "+json.dumps(report)[:1500])
    if not allow_revision:return
    changed={r["url"] for r in report["review"] if r["status"]==200}
    for a in work["due"]:
        urls=json.loads(a["source_urls"])
        if not urls:continue
        if a["kind"] in ("news","legacy"):
            if not NEWS:
                with ThreadPoolExecutor(max_workers=8) as pool:
                    NEWS.extend(x for batch in pool.map(sources,FEEDS) for x in batch)
            followups=[x for x in NEWS if x["primary"] and x["url"] not in urls and match(x,a) and x["date"]>=a["published"][:10] and domain(x["url"]) in {domain(u) for u in urls}]
            if not followups:continue
            lead=followups[0]
            others=[x for x in NEWS if not x["primary"] and match(x,lead)]
            if not others:continue
            evidence=[retrieve(x.copy()) for x in [lead]+others[:3]]
            previous=retrieve(dict(title=a["title"],primary=True,date=a["published"][:10],url=urls[0],publisher=domain(urls[0]),text=""))
            if not previous:continue
            evidence=[x for x in evidence if x]+[previous]
            if len(evidence)<3 or evidence[0]["url"]==previous["url"]:continue
            summary(str(api("fill",dict(revise=a["slug"],sources=evidence,evergreen=False))))
            break
        if a["topic"].startswith("https:") and urls[0] in changed and len(urls)==1:
            doc=retrieve(dict(title=a["title"],primary=True,date=NOW.date().isoformat(),url=urls[0],publisher=domain(urls[0]),text=""))
            if doc:
                summary(str(api("fill",dict(revise=a["slug"],sources=[doc],evergreen=True))))
                break

def verify_releases(recent):
    root="https://tanishqsingh.in/"
    def read(path):
        data,final=fetch(root+path,2_000_000,15)
        if final!=root+path:raise ValueError("Unexpected redirect: "+path)
        return data
    paths=["blogs/","blogs/feed.xml","blogs/sitemap.xml","llms.txt","llms-full.txt"]
    with ThreadPoolExecutor(max_workers=5) as pool:
        indexes=dict(zip(paths,pool.map(read,paths)))
    for row in recent:
        slug=row["slug"]
        if not re.fullmatch("[a-z0-9-]{1,100}",slug):raise ValueError("Invalid release slug")
        path="blogs/articles/"+slug+"/"
        article=read(path)
        if (root+path).encode() not in article or b'<article ' not in article:raise ValueError("Missing article "+slug)
        for index,data in indexes.items():
            if index=="blogs/sitemap.xml" and b"<sitemapindex" in data:
                data=read("blogs/sitemap-"+str(int(row["published"][:4]))+".xml")
            if path.encode() not in data:raise ValueError("Missing "+slug+" in "+index)
        v=int(row["version"] or 0)
        cover="blogs/covers/"+slug+(".v"+str(v) if v>1 else "")+".webp"
        if not v or cover.encode() not in article or cover.encode() not in indexes["blogs/"]:raise ValueError("Missing unique cover "+slug)
        image=read(cover)
        if not (image[:4]==b"RIFF" and image[8:12]==b"WEBP" and 100<len(image)<=70000):raise ValueError("Invalid WebP "+slug)
        summary("Public article, listing, feed, sitemap, both llms files and WebP checked ("+str(row.get("origin") or "reserve")+"): "+root+path)

def production_summary(report,today):
    approvals={r["day"]:r for r in report["approvals"]}
    releases={r["day"]:r for r in report["releases"]}
    lines=["### Production by calendar day (IST)", "Day | New approvals | News approved | Slots released | Covers | Automated news live | Incidents with covers",
           "---|---:|---:|---:|---:|---:|---:"]
    sustained=True
    for offset in range(8):
        day=(today-dt.timedelta(days=offset)).isoformat()
        a,r=approvals.get(day,{}),releases.get(day,{})
        counts=[a.get("approved",0),a.get("news",0),r.get("slots",0),r.get("covers",0),r.get("autoNews",0),r.get("incidents",0)]
        lines.append(day+" | "+" | ".join(map(str,counts)))
        if offset and (counts[0]<3 or counts[2:4]!=[3,3]):sustained=False
    lines.append("\nSeven full days with 3+ automatic approvals and three covered releases per day: "+("verified" if sustained else "not yet verified"))
    return "\n".join(lines)

def automate():
    summary("Recovery "+json.dumps(retry_api("recover",{})))
    state=retry_api("status",{})
    ready,target=state["ready"],state["target"]
    durable=state.get("evergreenReady",ready)
    covered=state.get("evergreenCovered",state.get("coverReady",ready))
    summary(f"Eligible inventory {ready} / {target}; evergreen {durable}; covered evergreen {covered}")
    # A fresh-news lane remains open even at target. Below the safety floor,
    # favor lasting inventory on alternate hours, preserving a broad news lane.
    fresh=state.get("discoveryRemaining",0)
    available=state.get("attemptsAvailable",state.get("attemptsRemaining",0))
    summary(f"Generation budget: {available} available in current UTC window; "
            f"{state.get('attemptsRemaining', available)} remaining today; discovery lane {fresh}")
    if "aiNeuronEstimate" in state:
        summary(f"Shared AI neuron estimate: {state['aiNeuronEstimate']}; text-window remainder: {state['aiNeuronRemaining']}; provider quota blocked: {state['aiQuotaBlocked']}; UTC reset: {state['aiQuotaReset']}")
    if ready<state.get("discoveryLimit",target) and available>0 and (fresh or durable<target):
        # A sub-day reserve is an emergency: prioritize durable reader guides.
        # Resume the alternating news lane once one day is secured.
        prefer_news=durable>=9 or (covered>=3 and NOW.hour%2==0)
        if not attempt_ai(state,prefer_news=prefer_news):
            summary("::warning::No draft approved. Inspect evidence and rejection reasons.")
            if fresh==2 and durable<target and available>=2:
                updated=retry_api("status",{})
                if updated.get("discoveryRemaining")==1 and updated.get("attemptsAvailable",updated.get("attemptsRemaining",0))>0:
                    attempt_ai(updated,prefer_news=False)
    elif available<=0 and durable<target:
        summary("::warning::Generation explicitly deferred: "+("provider neuron quota blocked until "+str(state.get("aiQuotaReset")) if state.get("aiQuotaBlocked") else "UTC attempt or neuron-window allowance exhausted")+"; no additional AI calls made.")
    if covered<9:
        summary("::warning::Covered evergreen inventory low: scheduled discovery and covers will retry.")
    # Monitoring must not compete with filling the reserve for scarce AI
    # attempts. Read-only monitoring still runs while the reserve is low.
    if "usedURLs" in state:
        try:maintain(allow_revision=covered>=9 and available>1)
        except Exception as e:summary("::warning::Deferred maintenance "+str(e)[:180])
    final=retry_api("status",{})
    summary("After review: "+str(final["ready"])+" eligible; "+str(final.get("coverReady",0))+" covered")
    try:
        report=retry_api("production",{})
        summary(production_summary(report,(NOW+dt.timedelta(minutes=330)).date()))
        verify_releases(report["recent"])
    except Exception as e:summary("::warning::Production verification unavailable "+str(e)[:160])
    # A low reserve is a capacity warning, not a failed execution. Keep the
    # publication quality/cover gates intact; only actual script/API errors fail CI.
    if final["ready"]<3:
        summary(f"::warning::Critical editorial reserve: {final['ready']} approved articles; at least 3 needed for one day. The next scheduled discovery will retry within the daily attempt budget. No unapproved drafts will publish.")
    if final.get("evergreenCovered",final["ready"])<9:
        summary("::warning::Less than three days of approved, covered evergreen inventory")

if __name__=="__main__":automate()
