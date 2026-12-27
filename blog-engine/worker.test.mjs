import test from "node:test";
import assert from "node:assert/strict";
import worker,{cleanSources,validateArticle,slugify} from "./worker.mjs";
test("blog landing, sitemap, auth and routing",async()=>{
 const env={BLOG:{get:async()=>null}};
 for(const path of ["/blogs/","/blogs/sitemap.xml","/blogs/feed.xml","/blogs/editorial/","/blogs/health"]){
  const r=await worker.fetch(new Request("https://tanishqsingh.in"+path),env);assert.equal(r.status,200);
 }
 assert.equal((await worker.fetch(new Request("https://tanishqsingh.in/blogs/_api/generate",{method:"POST"}),env)).status,401);
 assert.equal((await worker.fetch(new Request("https://tanishqsingh.in/blogs/articles/missing/"),env)).status,404);
 assert.equal((await worker.fetch(new Request("https://tanishqsingh.in/blogs"),env)).status,301);
});
test("source and claim validation",()=>{
 const s=cleanSources([{url:"https://a.example/1",title:"First source",date:"2026-12-26",publisher:"A",text:"Evidence ".repeat(20),primary:true},{url:"https://b.example/2",title:"Second source",date:"2026-12-26",publisher:"B",text:"Evidence ".repeat(20)}]);
 assert.equal(s.length,2);assert.throws(()=>cleanSources([{url:"javascript:alert(1)"}]));
 assert.throws(()=>validateArticle({title:"Invalid"},s));assert.equal(slugify("Hello, WORLD!"),"hello-world");
});
test("three-column list, nine items, filter-aware pagination and shared chrome",async()=>{
 const items=Array.from({length:20},(_,i)=>({slug:"story-"+i,title:"Story "+i,description:"Description "+i,category:i<15?"AI & Technology":"Cybersecurity",published:"2026-12-27T00:00:00Z"}));
 const {listing,slot,article}=await import("./worker.mjs");
 let html=await listing(items,new URL("https://tanishqsingh.in/blogs/")).text();
 assert.equal((html.match(/<article class="blog-card">/g)||[]).length,9);
 assert.match(html,/repeat\(3,minmax\(0,1fr\)\)/);
 assert.match(html,/class="nav-drop"/);assert.match(html,/class="mobile-drawer"/);assert.match(html,/class="cmdk"/);assert.match(html,/class="site-footer"/);assert.match(html,/Editorial Policy/);
 assert.match(html,/href="\/blogs\/\?page=2"/);
 html=await listing(items,new URL("https://tanishqsingh.in/blogs/?category=AI+%26+Technology&page=2")).text();
 assert.equal((html.match(/<article class="blog-card">/g)||[]).length,6);
 assert.match(html,/category=AI\+%26\+Technology/);assert.match(html,/aria-current="page">2/);
 html=await listing(items,new URL("https://tanishqsingh.in/blogs/?page=3")).text();
 assert.equal((html.match(/<article class="blog-card">/g)||[]).length,2);
 assert.match(html,/aria-disabled="true">Next/);
 const content=await article({...items[0],sources:[],intro_sources:[],sections:[]}).text();
 assert.match(content,/blog-compact-header/);assert.doesNotMatch(content,/class="nav-drop"/);
 assert.match(content,/Tanishq Singh · Published/);assert.doesNotMatch(content,/AI-assisted, editorially approved/);
 assert.match(content,/class="site-footer"/);
 assert.equal(slot(new Date("2026-12-27T01:45:00Z")),"2026-12-27T07");
 assert.equal(slot(new Date("2026-12-27T09:45:00Z")),"2026-12-27T15");
 assert.equal(slot(new Date("2026-12-27T17:45:00Z")),"2026-12-27T23");
 assert.equal(slot(new Date("2026-12-27T21:00:00Z")),"2026-12-27T23");
});


test("full navigation has direct page links and responsive blog controls",async()=>{
 const {listing}=await import("./worker.mjs");const html=await listing([],new URL("https://tanishqsingh.in/blogs/")).text();
 for(const [label,path] of [["About","about"],["Experience","experience"],["Projects","projects"],["Services","services"]]){
  assert.ok(html.includes('href="/'+path+'.html" class="nav-link nav-parent">'+label+'</a>'));
  assert.ok(html.includes('aria-label="'+label+' submenu"'));
 }
 assert.match(html,/class="blog-search-icon"/);assert.match(html,/class="blog-search-label">Search/);assert.match(html,/class="blog-toolbar blog-categories"/);assert.match(html,/overflow-x:auto/);
});


test("AI-readable documents and sitemap reflect the live published index",async()=>{
 const a={slug:"first-story",title:"First story",description:"A sourced summary",category:"AI & Technology",published:"2026-12-27T01:45:00Z",status:"published",intro_sources:["S1"],sections:[{heading:"Details",paragraphs:[{text:"Published evidence paragraph",sources:["S1"]}]}],sources:[{id:"S1",title:"Source article",publisher:"Example",url:"https://example.org/evidence",date:"2026-12-27",text:"PRIVATE SOURCE EXTRACT"}]};
 const lookup=new Map([["published-index",[a]],["article:"+a.slug,a],["draft:private",{title:"PRIVATE DRAFT"}]]);
 const env={BLOG:{get:async k=>lookup.get(k)||null}};
 const req=path=>new Request("https://tanishqsingh.in"+path);
 const compact=await worker.fetch(req("/llms.txt"),env);
 assert.equal(compact.status,200);assert.match(compact.headers.get("content-type"),/^text\/plain/);
 const c=await compact.text();assert.match(c,/\/blogs\/articles\/first-story\//);assert.match(c,/Shadow AI Detection Assessment/);assert.doesNotMatch(c,/Published evidence paragraph/);
 const detail=await (await worker.fetch(req("/llms-full.txt"),env)).text();
 assert.match(detail,/Published evidence paragraph/);assert.match(detail,/https:\/\/example.org\/evidence/);assert.doesNotMatch(detail,/PRIVATE SOURCE EXTRACT|PRIVATE DRAFT/);
 const b={...a,slug:"second-story",title:"Second story"};lookup.set("published-index",[b,a]);lookup.set("article:"+b.slug,b);
 for(const path of ["/llms.txt","/llms-full.txt","/blogs/sitemap.xml"]){
  const body=await (await worker.fetch(req(path),env)).text();assert.match(body,/\/blogs\/articles\/second-story\//);assert.match(body,/\/blogs\/articles\/first-story\//);
 }
 assert.equal(await (await worker.fetch(new Request("https://tanishqsingh.in/llms-full.txt",{method:"HEAD"}),env)).text(),"");
 assert.equal((await worker.fetch(new Request("https://tanishqsingh.in/llms.txt",{method:"POST"}),env)).status,405);
 const many=Array.from({length:35},(_,i)=>({...a,slug:"story-"+i,title:"Story "+i}));
 lookup.set("published-index",many);for(const x of many)lookup.set("article:"+x.slug,x);
 const limited=await (await worker.fetch(req("/llms-full.txt"),env)).text();assert.equal((limited.match(/Published evidence paragraph/g)||[]).length,10);assert.match(limited,/\/blogs\/articles\/story-29\//);assert.doesNotMatch(limited,/\/blogs\/articles\/story-30\//);
 const sitemap=await (await worker.fetch(req("/blogs/sitemap.xml"),env)).text();assert.match(sitemap,/\/blogs\/articles\/story-34\//);
});

test("reserve publishing is AI-independent, idempotent, and feeds discovery files",async()=>{
 const {runSlot,autoStatus,RESERVE,slot}=await import("./worker.mjs");
 const kv=new Map();const env={BLOG:{get:async k=>kv.get(k)||null,put:async(k,v)=>kv.set(k,k.startsWith("attempt:")?v:JSON.parse(v))},AI:{run:async()=>{throw Error("AI down")}}};
 const first=await runSlot(env,{},"2026-12-27T07");
 assert.equal(first.published,true);assert.equal(first.kind,"reserve");
 const second=await runSlot(env,{},"2026-12-27T07");assert.equal(second.alreadyPublished,true);
 assert.equal(kv.get("published-index").length,1);
 const next=await runSlot(env,{},"2026-12-27T15");assert.equal(next.published,true);assert.notEqual(next.url,first.url);
 assert.equal((await autoStatus(env,"2026-12-27T15")).reserveRemaining,RESERVE.length-2);
 for(const path of ["/blogs/sitemap.xml","/blogs/feed.xml","/llms.txt","/llms-full.txt"]){const body=await (await worker.fetch(new Request("https://tanishqsingh.in"+path),env)).text();assert.ok(body.includes(first.url));assert.ok(body.includes(next.url));}
 assert.equal((await worker.fetch(new Request(first.url),env)).status,200);
 for(const row of RESERVE){assert.match(row[2],/^https:\/\//);assert.ok(row[5].length>80&&row[7].length>80);}
});

test("Cloudflare-only preparation respects an already consumed slot",async()=>{
 const {prepareDirect}=await import("./worker.mjs");
 const env={BLOG:{get:async k=>k.startsWith("attempt:")?"1":null}};
 const result=await prepareDirect(env,"2026-12-28T07",async()=>{throw Error("Must not fetch")});
 assert.equal(result.prepared,false);assert.match(result.reason,/Already/);
});

test("direct official-documentation preparation works without GitHub",async()=>{
 const {prepareDirect}=await import("./worker.mjs");
 const kv=new Map();const env={BLOG:{get:async k=>kv.get(k)||null,put:async(k,v)=>kv.set(k,k.startsWith("attempt:")?v:JSON.parse(v))},
 AI:{run:async(_model,options)=>options.max_tokens===300?{response:{pass:true,reason:"Supported"}}:{response:{title:"A Practical Explanation of a Documented Command for Beginners",description:"This test tutorial demonstrates the expected shape of a source-backed evergreen draft.",category:"AI & Technology",intro_sources:["S1"],sections:[{heading:"Step one",paragraphs:[{text:"A test paragraph establishes the structure of the article for this mock documentation. ".repeat(5),sources:["S1"]}]},{heading:"Step two",paragraphs:[{text:"A second mock paragraph supplies enough words for the validation logic and checks the structure. ".repeat(5),sources:["S1"]}]}]}}}};
 const mock=async url=>({ok:true,url,headers:new Headers(),text:async()=>url.endsWith("/docs")||url.endsWith("index.html")?'<a href="https://git-scm.com/docs/git-check-ignore">Git command</a>':'<main><h1>Git check-ignore</h1>'+('Mock documentation evidence. '.repeat(50))+'</main>'});
 const result=await prepareDirect(env,"2026-12-28T07",mock);
 assert.equal(result.prepared,true);assert.ok(kv.has("draft:2026-12-28T07"));
});
