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
 const s=cleanSources([{url:"https://a.example/1",title:"First source",date:"2026-12-26",publisher:"A",text:"Evidence ".repeat(70),primary:true},{url:"https://b.example/2",title:"Second source",date:"2026-12-26",publisher:"B",text:"Evidence ".repeat(70)}]);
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

import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {runSlot,pack,unpack,parsePart,status,archiveOld,recover} from "./worker.mjs";
function fixtureReview(db,slug){
 db.prepare("INSERT OR REPLACE INTO article_quality VALUES(?,?,?,?,?,?)").run(slug,new Date().toISOString(),null,100,"[]","[]");
 db.prepare("INSERT OR REPLACE INTO article_evidence VALUES(?,?)").run(slug,"{}");
}
test("rolling inventory rejects short posts, preserves 1500–2500-word bounds, and publishes each slot once",async()=>{
 const db=new DatabaseSync(":memory:");db.exec(readFileSync(new URL("./schema.sql",import.meta.url),"utf8"));
 const ARCHIVE={prepare(q){return {bind(...p){const st=db.prepare(q);return {first:async()=>st.get(...p)||null,all:async()=>({results:st.all(...p)}),run:async()=>st.run(...p)}}}}};
 const kv=new Map();const env={ARCHIVE,BLOG:{get:async k=>kv.get(k),put:async(k,v)=>kv.set(k,v)}};
 const source={id:"S1",url:"https://docs.python.org/3/library/venv.html",title:"venv",publisher:"Python",date:"2026-12-27"};
 const draft={title:"How to work with isolated Python virtual environments",description:"An original practical introduction to Python environments and dependencies.",category:"AI & Technology",intro_sources:["S1"],sections:Array.from({length:3},(_,i)=>({heading:"Section "+i,paragraphs:Array.from({length:3},(_,j)=>({text:Array.from({length:180},(_,k)=>"word"+i+j+k).join(" "),sources:["S1"]}))}))};
 const a=validateArticle(draft,[source],true);assert.equal(a.words,1620);assert.throws(()=>validateArticle({...draft,sections:draft.sections.slice(0,2)},[source],true));
 assert.throws(()=>validateArticle({...draft,sections:[...draft.sections,...draft.sections]},[source],true));
 assert.deepEqual(await unpack(await pack(a)),a);
 assert.equal(parsePart("## Heading\nA supported sentence. [S1]",["S1"])[0].paragraphs[0].text,"A supported sentence.");
 assert.throws(()=>parsePart("## Heading\nNo citations",["S1"]));
 const now=new Date().toISOString();
 for(let i=0;i<22;i++)db.prepare("INSERT INTO articles(slug,title,description,category,kind,created,words,source_urls,topic,body) VALUES(?,?,?,?,?,?,?,?,?,?)").run("article-"+i,"Title "+i,a.description,a.category,"evergreen",now,i===0?100:a.words,JSON.stringify([source.url]),"topic-"+i,await pack({...a,slug:"article-"+i,title:"Title "+i}));
 for(let i=0;i<22;i++)fixtureReview(db,"article-"+i);
 assert.equal((await status(env)).ready,21);
 const first=await runSlot(env,"2026-12-28T07");assert.equal(first.words,1620);
 assert.equal((await runSlot(env,"2026-12-28T07")).alreadyPublished,true);
 const second=await runSlot(env,"2026-12-28T15");assert.notEqual(first.url,second.url);
 assert.equal((await status(env)).ready,19);
 for(const path of ["/blogs/","/blogs/sitemap.xml","/blogs/feed.xml","/llms.txt","/llms-full.txt"]){const contents=await (await worker.fetch(new Request("https://tanishqsingh.in"+path),env)).text();assert.ok(contents.includes("article-1"));assert.ok(contents.includes("article-2"));}
 assert.equal((await worker.fetch(new Request(first.url),env)).status,200);
 db.prepare("UPDATE articles SET published=? WHERE slug=?").run("2020-01-01T00:00:00Z","article-1");
 assert.equal((await archiveOld(env)).staged,true);assert.equal((await archiveOld(env)).archived,true);
 assert.equal((await worker.fetch(new Request(first.url),env)).status,200);
 assert.equal((await worker.fetch(new Request("https://tanishqsingh.in/blogs/articles/article-0/"),env)).status,404);
 db.prepare("INSERT INTO scheduler_state(name,value) VALUES('next_slot',?)").run("2020-01-01T07");
 const recovered=await recover(env);assert.equal(recovered.length,3);
 assert.equal(db.prepare("SELECT value FROM scheduler_state WHERE name='next_slot'").get().value,"2020-01-02T07");
});

import {caseGuide,CASE_CAPACITY,replenishCase} from "./worker.mjs";
test("every executable tutorial is original-length, unique, cited and has reproducible code",()=>{
 assert.ok(CASE_CAPACITY>=270);
 const slugs=new Set(),topics=new Set();
 for(let i=0;i<CASE_CAPACITY;i++){
  const draft=caseGuide(i),a=validateArticle(draft,draft.sources,true);
  assert.ok(a.words>=1500&&a.words<=2500);
  assert.equal(slugs.has(a.slug),false);assert.equal(topics.has(a.topic),false);slugs.add(a.slug);topics.add(a.topic);
  assert.ok(a.sources.every(x=>x.url.startsWith("https://developer.mozilla.org/")));
  assert.ok(a.sections.flatMap(x=>x.paragraphs).filter(x=>x.code).length>=4);
 }
 assert.throws(()=>caseGuide(CASE_CAPACITY));
});
test("legacy case articles cannot enter publication eligibility",async()=>{
 const db=new DatabaseSync(":memory:");db.exec(readFileSync(new URL("./schema.sql",import.meta.url),"utf8"));
 const ARCHIVE={prepare(q){return {bind(...p){const st=db.prepare(q);return {first:async()=>st.get(...p)||null,all:async()=>({results:st.all(...p)}),run:async()=>st.run(...p)}}}}};
 const env={ARCHIVE};
 assert.equal((await replenishCase(env)).prepared,true);
 assert.equal((await status(env)).ready,0);
 assert.equal((await runSlot(env,"2026-12-28T07")).published,false);
});
import {dataGuide,replenishData,DATA_CAPACITY,DATA_INDICATORS,DATA_PAIRS} from "./worker.mjs";
test("official data analysis validates length, source provenance, actual paired years, independent arithmetic and database insertion",async()=>{
 const pair=DATA_PAIRS[0],indicator=DATA_INDICATORS[0];
 const fixture=code=>[{},Array.from({length:20},(_,i)=>({date:String(2000+i),countryiso3code:code,country:{value:code===pair.a?"India":"Bangladesh"},indicator:{id:indicator[0]},value:i*2+(code===pair.a?5:9),obs_status:""}))];
 const draft=dataGuide(pair,indicator,fixture(pair.a),fixture(pair.b)),a=validateArticle(draft,draft.sources,true);
 assert.ok(a.words>=1500&&a.words<=2500);assert.ok(a.sources.every(x=>x.url.includes("worldbank.org")));assert.ok(DATA_CAPACITY>1000);
 assert.match(JSON.stringify(a), /2000–2019/);assert.match(JSON.stringify(a), /changeA/);
 const db=new DatabaseSync(":memory:");db.exec(readFileSync(new URL("./schema.sql",import.meta.url),"utf8"));
 const ARCHIVE={prepare(q){return {bind(...p){const st=db.prepare(q);return {first:async()=>st.get(...p)||null,all:async()=>({results:st.all(...p)}),run:async()=>st.run(...p)}}}}};
 const env={ARCHIVE};
 const result=await replenishData(env,async url=>new Response(JSON.stringify(fixture(url.includes(pair.a)?pair.a:pair.b))));
 assert.equal(result.prepared,true);assert.equal((await status(env)).ready,0);
 const failed=await replenishData(env,async()=>{throw Error("network down")});
 assert.equal(failed.prepared,false);assert.equal((await replenishCase(env)).prepared,true);
});

import {parseGeneratedPart} from "./worker.mjs";
test("news citation repair retries once, preserves explicit provenance, and rejects unsupported output",async()=>{
 const sentence="The source describes a documented example with enough text to satisfy the minimum paragraph length.";
 const sources=[{id:"S1",text:sentence},{id:"S2",text:sentence}];
 let calls=0;
 const goodEnv={AI:{run:async()=>({response:++calls===1?"## Heading\n"+sentence:"## Heading\n"+sentence+" [S1,S2]"})}};
 const sections=await parseGeneratedPart(goodEnv,"prompt","model",sources,false);
 assert.equal(calls,2);assert.deepEqual(sections[0].paragraphs[0].sources,["S1","S2"]);
 let badCalls=0;const badEnv={AI:{run:async()=>{badCalls++;return {response:"## Heading\n"+sentence}}}};
 await assert.rejects(()=>parseGeneratedPart(badEnv,"prompt","model",sources,false),/Missing per-paragraph citations/);
 assert.equal(badCalls,2);
});

import {dataCandidate} from "./worker.mjs";
test("data cursor visits every country-pair indicator combination once and then refreshes",()=>{
 const seen=new Set();
 for(let i=0;i<DATA_CAPACITY;i++){const {pair,indicator}=dataCandidate(i),key=pair.a+":"+pair.b+":"+indicator[0];assert.equal(seen.has(key),false);seen.add(key);}
 assert.equal(seen.size,DATA_CAPACITY);assert.deepEqual(dataCandidate(DATA_CAPACITY),dataCandidate(0));
});

import {newsCorroborated} from "./worker.mjs";
test("unrelated annual roundup sources are rejected before model generation",()=>{
 assert.equal(newsCorroborated([{title:"MIT community in 2026: A year in review",primary:true,url:"https://news.mit.edu/example"},{title:"Gaming review of 2026",primary:false,url:"https://www.theguardian.com/example"}]),false);
 assert.equal(newsCorroborated([{title:"NASA Artemis Orion spacecraft moon mission",primary:true,url:"https://www.nasa.gov/example"},{title:"Artemis Orion spacecraft moon mission explained",primary:false,url:"https://www.bbc.com/example"}]),true);
});


test("generated cover metadata is rendered on listing, article and sitemap only after upload",async()=>{
 const {listing,article,sitemap,coverPrompt}=await import("./worker.mjs");
 const a={slug:"device-study",title:"How mobile subscriptions differ",description:"A comparison of subscriptions and people",category:"Global Developments",published:"2026-12-28T00:00:00Z",cover_bytes:40000,sources:[],intro_sources:[],sections:[]};
 const html=await listing([a,{...a,slug:"missing",cover_bytes:null}],new URL("https://tanishqsingh.in/blogs/")).text();
 assert.equal((html.match(/class="blog-card-cover"/g)||[]).length,1);
 assert.match(html,/\/blogs\/covers\/device-study\.webp/);
 const detail=await article(a).text();assert.match(detail,/blog-hero-cover/);assert.match(detail,/og:image/);assert.match(detail,/summary_large_image/);assert.match(detail,/"image":"https:\/\/tanishqsingh.in\/blogs\/covers\/device-study.webp"/);
 assert.match(await sitemap([a]).text(),/<image:loc>https:\/\/tanishqsingh.in\/blogs\/covers\/device-study.webp<\/image:loc>/);
 assert.match(coverPrompt(a),/mobile subscriptions/);assert.match(coverPrompt(a),/letters, words/);
 const python={...a,title:"Python Virtual Environments: A Practical Guide to Cleaner Projects",description:"Keep project dependencies isolated",slug:"python-virtual-environments-a-practical-guide-to-cleaner-projects",cover_version:3};
 const prompt=coverPrompt(python);assert.match(prompt,/software runtime chambers/);assert.match(prompt,/no animals or reptiles/);assert.doesNotMatch(prompt,/clay python snake/);
 assert.match(await listing([python],new URL("https://tanishqsingh.in/blogs/")).text(),/cleaner-projects\.v3\.webp/);
});
test("cover queue is limited, authenticated storage is idempotent, missing covers do not expose drafts",async()=>{
 const {generateCover,saveCover,serveCover,validWebP}=await import("./worker.mjs");
 const db=new DatabaseSync(":memory:");db.exec(readFileSync(new URL("./schema.sql",import.meta.url),"utf8"));
 const ARCHIVE={prepare(q){return {bind(...p){const st=db.prepare(q);return {first:async()=>st.get(...p)||null,all:async()=>({results:st.all(...p)}),run:async()=>st.run(...p)}}}}};
 db.prepare("INSERT INTO articles(slug,title,description,category,kind,created,published,words,source_urls,body) VALUES(?,?,?,?,?,?,?,?,?,?)").run("one","Title about renewable energy","Editorial context","Science & Innovation","evergreen","2026-12-28","2026-12-28",1600,"[]","{}");
 const objects=new Map(), COVERS={head:async k=>objects.get(k)||null,get:async k=>objects.get(k)||null,put:async(k,b)=>{objects.set(k,{size:b.length,body:b,httpMetadata:{contentType:"image/webp"},httpEtag:'"abc"'})}};
 const env={ARCHIVE,COVERS,AI:{run:async()=>({image:"YWJj"})}};
 const job=await generateCover(env);assert.equal(job.slug,"one");
 assert.equal((await generateCover(env)).slug,"editorial-fallback");
 const b=Uint8Array.from(atob("UklGRpoCAABXRUJQVlA4II4CAADwSACdASoAA7ABPm02mUmkIyKhIAgAgA2JaW7hd2EbQAnsA99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych77ZOQ99snIe+2TkPfbJyHvtk5D32ych76wAAP7/5Xu///0JP/+Js//pNnwiv9JdLjX7wINqcCAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="),c=>c.charCodeAt(0));
 // Use a real WebP generated by Pillow, checked below in Python as well.
 assert.ok(validWebP(b));
 const image=btoa(String.fromCharCode(...b));
 assert.equal((await saveCover(env,{slug:"editorial-fallback",webp:image})).stored,true);
 assert.equal((await generateCover(env)).reason,"No eligible missing covers");
 assert.equal((await serveCover(new Request("https://tanishqsingh.in/blogs/covers/editorial-fallback.webp"),env,"editorial-fallback",1)).status,200);
 assert.equal((await saveCover(env,{slug:"one",webp:btoa(String.fromCharCode(...b))})).stored,true);
 assert.equal((await saveCover(env,{slug:"one",webp:btoa(String.fromCharCode(...b))})).alreadyStored,true);
 const r=await serveCover(new Request("https://tanishqsingh.in/blogs/covers/one.webp"),env,"one");assert.equal(r.status,200);assert.equal(r.headers.get("content-type"),"image/webp");
 assert.equal((await serveCover(new Request("https://tanishqsingh.in/blogs/covers/none.webp"),env,"none")).status,404);
 await assert.rejects(saveCover(env,{slug:"missing",webp:btoa(String.fromCharCode(...b))}),/No eligible article/);
 assert.equal((await generateCover({ARCHIVE})).reason,"Cover storage not configured");
 // Prepare a real draft cover privately and publish it ahead of an uncovered older draft.
 const insert=db.prepare("INSERT INTO articles(slug,title,description,category,kind,created,words,source_urls,body) VALUES(?,?,?,?,?,?,?,?,?)");
 insert.run("older-uncovered","Older Uncovered","Context","AI & Technology","evergreen","2026-12-26",1600,"[]","{}");
 insert.run("private-draft","Private draft","Context","AI & Technology","evergreen","2026-12-27",1600,"[]","{}");
 fixtureReview(db,"older-uncovered");fixtureReview(db,"private-draft");
 assert.equal((await generateCover(env)).slug,"older-uncovered");
 assert.equal((await generateCover(env)).slug,"private-draft");
 assert.equal((await saveCover(env,{slug:"private-draft",webp:image})).stored,true);
 assert.equal((await serveCover(new Request("https://tanishqsingh.in/blogs/covers/private-draft.v2.webp"),env,"private-draft",2)).status,404);
 const published=await runSlot(env,"2026-12-29T23");
 assert.match(published.url,/private-draft/);
 assert.equal((await serveCover(new Request("https://tanishqsingh.in/blogs/covers/private-draft.v2.webp"),env,"private-draft",2)).status,200);
 assert.equal(db.prepare("SELECT published FROM articles WHERE slug='older-uncovered'").get().published,null);
});

test("full safety queue leaves bounded discovery capacity and rotates covered topics",async()=>{
 const {slot,generate,discoveryState}=await import("./worker.mjs");
 const db=new DatabaseSync(":memory:");db.exec(readFileSync(new URL("./schema.sql",import.meta.url),"utf8"));
 const ARCHIVE={prepare(q){return {bind(...p){const st=db.prepare(q);return {first:async()=>st.get(...p)||null,all:async()=>({results:st.all(...p)}),run:async()=>st.run(...p)}}}}};
 const env={ARCHIVE,AI:{run:async()=>{throw Error("simulated model outage")}}};
 const insert=db.prepare("INSERT INTO articles(slug,title,description,category,kind,created,words,source_urls,topic,body) VALUES(?,?,?,?,?,?,?,?,?,?)");
 for(let i=0;i<60;i++){
   insert.run("test-"+i,"Test "+i,"demo",i===5?"Global Developments":"AI & Technology","evergreen","2026-12-01",1620,"[]","case:"+i,"{}");
   db.prepare("INSERT INTO blog_covers(slug,bytes,created) VALUES(?,?,?)").run("test-"+i,12000,"2026-12-01");fixtureReview(db,"test-"+i);
 }
 const evidence={evergreen:true,sources:[{title:"Python environments",publisher:"Python",date:"2026-12-28",primary:true,url:"https://docs.python.org/3/library/venv.html",text:"official documentation ".repeat(50)}]};
 for(const n of [2,1]){
   assert.equal((await discoveryState(env)).discoveryRemaining,n);
   await assert.rejects(generate(env,evidence),/simulated model outage/);
 }
 assert.equal((await discoveryState(env)).discoveryRemaining,0);
 assert.equal((await generate(env,evidence)).prepared,false);
 assert.equal((await status(env)).ready,60);
 assert.match((await runSlot(env,"2026-12-30T07")).url,/test-0\/$/);
 assert.match((await runSlot(env,"2026-12-30T15")).url,/test-5\/$/);
 db.prepare("UPDATE articles SET kind='news',created=? WHERE slug='test-8'").run(new Date().toISOString());
 assert.match((await runSlot(env,"2026-12-30T23")).url,/test-8\/$/);
 db.prepare("DELETE FROM attempts").run();
 db.prepare("INSERT INTO scheduler_state VALUES('fresh_slot',?)").run(slot());
 assert.equal((await discoveryState(env)).discoveryRemaining,0);
 db.close();
});
test("every eight-hour boundary and preceding minute through 2126",async()=>{
 const {slot}=await import("./worker.mjs");
 let previous;
 for(let ms=Date.UTC(2026,11,30,1,45);ms<Date.UTC(2126,11,30,1,45);ms+=28800000){
  const utc=new Date(ms), key=slot(utc);
  assert.equal(key,utc.toISOString().slice(0,10)+"T"+({1:"07",9:"15",17:"23"})[utc.getUTCHours()]);
  if(previous)assert.equal(slot(new Date(ms-60000)),previous);
  previous=key;
 }
});
test("unknown citations cannot be silently remapped to an official source",async()=>{
 const correct="This paragraph has one specific, verifiable source and should be preserved by the citation check.";
 const invalid="This different claim cites a nonexistent reference and must be removed as a whole from the response.";
 const sources=[{id:"S1",text:correct}];
 const env={AI:{run:async()=>({response:"## Output\n"+correct+" [S1]\n"+invalid+" [S1,S9]"})}};
 for(const official of [true,false]){
  const sections=await parseGeneratedPart(env,"prompt","model",sources,official);
  assert.deepEqual(sections[0].paragraphs,[{text:correct,sources:["S1"]}]);
 }
 assert.throws(()=>parsePart("## Output\n"+invalid+" [S99]",["S1"],true),/Unknown/);
});
test("reject boilerplate, repeated openings and flattened code before review",async()=>{
 const {checkEditorialStructure}=await import("./worker.mjs");
 const section=(heading,text)=>({heading,paragraphs:[{text}]});
 const prefix="Use a layered mapping to select a setting from environment values before falling back to the default configuration.";
 assert.throws(()=>checkEditorialStructure([section("Example",prefix),section("Other",prefix+" Extra.")]),/opening/);
 assert.throws(()=>checkEditorialStructure([section("Direct Answer and Relevant Date","example")]),/heading/);
 assert.throws(()=>checkEditorialStructure([section("One","first"),section("One!","second")]),/heading/);
 assert.throws(()=>checkEditorialStructure([section("Output","Example "+String.fromCharCode(96).repeat(3)+"python x = 1")]),/Unrenderable/);
 checkEditorialStructure([section("Which mapping changes?",prefix),section("Looking up a missing key","A separate example.")]);
});

import {citationWriter,screen,similarity,fingerprint,tableHtml} from "./worker.mjs";
test("citation deduplication, escaping, editorial residue and article similarity",()=>{
 const s={id:"S1",url:"https://example.org/",title:"Document <1>"};
 const cite=citationWriter({sources:[s]});
 assert.match(cite(["S1","S1"]),/Document &lt;1&gt;/);
 assert.equal(cite(["S1"]),"");
 assert.match(tableHtml([["Units"],["<x>"]]),/<th.*scope="col".*&lt;x&gt;/);
 const a={title:"X",description:"Description",sections:[{heading:"Answer",paragraphs:[{text:"An example with enough words for comparing two drafts as a basic regression test."}]}]};
 assert.equal(similarity(fingerprint(a),fingerprint(a)),1);
 a.sections[0].paragraphs[0].text="remaining 0 intervals";assert.throws(()=>screen(a),/residue/);
});

import {pruneRepetition} from "./worker.mjs";
test("a repeated lead is removed before counting words and retains other source IDs",()=>{
 const first="A queue of pending jobs can grow while a slow runner processes its current task before accepting another request.";
 const make=(text,id)=>({text,sources:[id]});
 const a=make(first+" Inspect the queue.","S1"),b=make(first+" Run the tool.","S2"),c=make("Consider how a run is cancelled.","S3");
 const r=pruneRepetition([{heading:"One",paragraphs:[a]},{heading:"Two",paragraphs:[b,c]}]);
 assert.deepEqual(r.map(s=>s.paragraphs),[[a],[c]]);
});

test("uncertified fenced code is excluded before review",async()=>{
 const {parseGeneratedPart}=await import("./worker.mjs");
 const text="A sufficiently detailed paragraph about the documented operation provides the reader with enough context.";
 const AI={run:async()=>({response:"## A documented operation\n"+text+" [S1]\n```js\nexample();\n```"})};
 const output=await parseGeneratedPart({AI},"","",[{id:"S1"}],true);
 assert.equal(output[0].paragraphs[0].text,text);
 assert.equal(output[0].paragraphs.length,1);
});

import {consolidateSections} from "./worker.mjs";
test("duplicate topic headings merge without dropping cited paragraphs",()=>{
 const a={text:"a",sources:["S1"]},b={text:"b",sources:["S2"]};
 const sections=consolidateSections([{heading:"Queue time",paragraphs:[a]},{heading:"Queue time!",paragraphs:[b]}]);
 assert.deepEqual(sections,[{heading:"Queue time",paragraphs:[a,b]}]);
});
test("format cleanup retains prose and only verified citation IDs",async()=>{
 const {parseGeneratedPart}=await import("./worker.mjs");
 const text="The **documented workflow** provides a clear starting point for this specific comparison between two implementations.";
 const AI={run:async()=>({response:"## An example\n"+text+" [S1]"})};
 const out=await parseGeneratedPart({AI},"","",[{id:"S1"}],true);
 assert.deepEqual(out[0].paragraphs,[{text:text.replaceAll("**",""),sources:["S1"]}]);
});
test("editorial instructions are caught at the heading repair stage",async()=>{
 const {checkEditorialStructure}=await import("./worker.mjs");
 for(const heading of ["Supported by Documentation","Specific Configuration Options","How the Feature Works"]){
  assert.throws(()=>checkEditorialStructure([{heading,paragraphs:[]}]),/heading/);
 }
});

import {sourceOverlapCheck} from "./worker.mjs";
test("verbatim prose is removed before length recovery without treating short identifiers as plagiarism",()=>{
 const sentence="A well formed paragraph has at least one useful observation that readers can independently verify";
 const overlap=sourceOverlapCheck([{text:sentence}]);
 assert.equal(overlap("Example. "+sentence+"."),true);
 assert.equal(overlap("One useful observation can make a guide worth reading."),false);
});

test("review numbers are unique across sections and never leak into stored prose",async()=>{
 const {numberParagraphs}=await import("./worker.mjs");
 const article={sections:[{paragraphs:[{text:"first"},{text:"second"}]},{paragraphs:[{text:"third"}]}],sources:["evidence"]};
 const out=numberParagraphs(article);
 assert.deepEqual(out.sections.flatMap(s=>s.paragraphs.map(p=>p.id)),["P1","P2","P3"]);
 assert.equal(out.sources,undefined);
 assert.equal(article.sections[1].paragraphs[0].id,undefined);
});

import {readerPolicy,readerView,parsePipeTable} from "./worker.mjs";
test("legacy pipe tables become semantic HTML and internal API notes are removed",()=>{
 const a={title:"Electricity access in India and Nepal",description:"Summary",topic:"worldbank:example",category:"Global Developments",sources:[{id:"S1",title:"World Bank data",url:"https://api.worldbank.org/v2/country/IND/indicator/EG.ELC.ACCS.ZS?format=json"},{id:"S2",title:"API documentation",url:"https://datahelpdesk.worldbank.org/test"}],sections:[{heading:"Electricity access",paragraphs:[{text:"Historical figures",sources:["S1"],code:"Year | India | Nepal\n2005 | 68.8 | 46.1\n2024 | 99.9 | 97.9"}]},{heading:"Reproduce the calculations from the source",paragraphs:[{text:"API documentation",code:"const paired=[];",sources:["S2"]}]}]};
 assert.throws(()=>readerPolicy(a));
 const clean=readerView(a);
 assert.equal(clean.sections.length,1);
 assert.equal(clean.sections[0].paragraphs[0].table.length,3);
 assert.equal(clean.sections[0].paragraphs[0].code,undefined);
 assert.equal(clean.sources.length,1);
 assert.match(clean.sources[0].url,/data.worldbank.org/);
 assert.doesNotThrow(()=>readerPolicy(clean));
 assert.deepEqual(parsePipeTable("| Year | Value |\n|---|---|\n| 2024 | 10 |"),[["Year","Value"],["2024","10"]]);
 assert.equal(parsePipeTable("const x = a || b;"),null);
});

test("bounded reader-first section generation reaches long-form approval and publishes exactly once",async()=>{
 const db=new DatabaseSync(":memory:");
 db.exec(readFileSync(new URL("./schema.sql",import.meta.url),"utf8"));
 const ARCHIVE={prepare(q){return {bind(...p){const st=db.prepare(q);return {first:async()=>st.get(...p)||null,all:async()=>({results:st.all(...p)}),run:async()=>st.run(...p)}}}},batch:async ops=>Promise.all(ops.map(op=>op.run()))};
 let calls=0,reviews=0;
 const {generate}=await import("./worker.mjs");
 const env={ARCHIVE,AI:{run:async(_model,{messages})=>{
  const prompt=messages.at(-1).content;
  if(prompt.includes("Write eight distinct"))return {response:Array.from({length:8},(_,i)=>"A specific independently supported reader question "+i).join("\n")};
  if(prompt.includes("Return exactly three lines"))return {response:"Understand how Time Machine protects Mac files\nA clear explanation of backup choices, file restoration and checking recent backups.\nConsumer Tech"};
  if(prompt.includes("Act as a skeptical fact checker"))return {response:++reviews===1?"FAIL P1,P4\nFixture: unsupported paragraphs":"PASS"};
  if(prompt.includes("Correct every identified paragraph"))return {response:"[]"};
  const n=++calls;
  return {usage:{prompt_tokens:1000,completion_tokens:500},response:"## A distinct reader question "+n+"\n"+Array.from({length:3},(_,j)=>Array.from({length:92},(_,k)=>"distinct"+n+"x"+j+"y"+k).join(" ")+" [S1]").join("\n")};
 }}};
 const ret=await generate(env,{evergreen:true,sources:[{title:"Time Machine backup",url:"https://support.apple.com/en-us/104984",publisher:"Apple Support",date:new Date().toISOString().slice(0,10),primary:true,text:"Distinct documentary evidence for fixture testing only. ".repeat(30)}]});
 assert.equal(ret.prepared,true);assert.ok(ret.words>=1500&&ret.words<=2500);assert.equal(reviews,2);
 assert.equal((await status(env,false)).ready,1);
 const publication=await runSlot(env,"2027-01-01T23");
 assert.equal(publication.published,true);
 assert.equal((await runSlot(env,"2027-01-01T23")).alreadyPublished,true);
 assert.equal((await status(env,false)).ready,0);
});

test("structured model citations never leak into article prose and unknown IDs cannot be silently mapped",async()=>{
 const {cleanStructuredParagraph}=await import("./worker.mjs");
 const text="This paragraph contains a substantive supported explanation and a second sentence for the reader.";
 assert.deepEqual(cleanStructuredParagraph({text:text+" [S1]",sources:["S1"]},["S1","S2"]),{text,sources:["S1"]});
 assert.equal(cleanStructuredParagraph({text:text+" [S2]",sources:["S1"]},["S1","S2"]),null);
 assert.equal(cleanStructuredParagraph({text:text+" [S99]",sources:["S99"]},["S1"]),null);
});

test("unsupported precise obligations cannot survive a cited paragraph",async()=>{
 const {unsupportedQuantities}=await import("./worker.mjs");
 const sources=[{id:"S1",text:"Issuers provide 30 days' notice."},{id:"S2",text:"A different rule uses 45 days."}];
 assert.equal(unsupportedQuantities({text:"The issuer must give 45 days' notice.",sources:["S1"]},sources),true);
 assert.equal(unsupportedQuantities({text:"The issuer must give 30 days' notice.",sources:["S1"]},sources),false);
});

test("the daily 12-attempt limit is available throughout the UTC day",async()=>{
 const {pacedAllowance}=await import("./worker.mjs");
 for(const [hour,limit] of [[0,12],[7,12],[8,12],[15,12],[16,12],[23,12]])assert.equal(pacedAllowance(new Date(Date.UTC(2027,0,1,hour))),limit);
});
test("unreviewed drafts, expired news and uncovered reserves cannot be published",async()=>{
 const db=new DatabaseSync(":memory:");db.exec(readFileSync(new URL("./schema.sql",import.meta.url),"utf8"));
 const ARCHIVE={prepare(q){return {bind(...p){const st=db.prepare(q);return {first:async()=>st.get(...p)||null,all:async()=>({results:st.all(...p)}),run:async()=>st.run(...p)}}}}};
 const env={ARCHIVE,COVERS:{}},ins=db.prepare("INSERT INTO articles(slug,title,description,category,kind,created,words,source_urls,body) VALUES(?,?,?,?,?,?,?,?,?)");
 for(const [slug,kind,created] of [["unreviewed","evergreen",new Date().toISOString()],["uncovered","evergreen",new Date().toISOString()],["expired","news",new Date(Date.now()-48*3600000).toISOString()],["safe","evergreen",new Date().toISOString()]]){
  ins.run(slug,slug,"context","Everyday Guides",kind,created,1600,"[]","{}");
  if(slug!=="unreviewed")fixtureReview(db,slug);
  if(slug!=="uncovered")db.prepare("INSERT INTO blog_covers(slug,bytes,created) VALUES(?,?,?)").run(slug,1000,created);
 }
 let state=await status(env,false);assert.equal(state.ready,2);assert.equal(state.evergreenReady,2);assert.equal(state.coverReady,1);
 const pub=await runSlot(env,"2027-01-01T23");assert.match(pub.url,/safe\/$/);
 assert.equal((await runSlot(env,"2027-01-02T07")).published,false);
 assert.equal((await runSlot(env,"2027-01-01T23")).alreadyPublished,true);
});
test("verified R2 article archive retains published route and refuses corrupt archival reads",async()=>{
 const db=new DatabaseSync(":memory:");db.exec(readFileSync(new URL("./schema.sql",import.meta.url),"utf8"));
 const ARCHIVE={prepare(q){return {bind(...p){const st=db.prepare(q);return {first:async()=>st.get(...p)||null,all:async()=>({results:st.all(...p)}),run:async()=>st.run(...p)}}}}};
 const obj=new Map(),COVERS={get:async k=>obj.has(k)?{text:async()=>obj.get(k)}:null,put:async(k,b)=>obj.set(k,b)};
 const record={slug:"old",title:"A useful older article",description:"A descriptive article summary",category:"Everyday Guides",sources:[],sections:[],intro_sources:[]};
 const packed=await pack(record);
 db.prepare("INSERT INTO articles(slug,title,description,category,kind,created,published,words,source_urls,body) VALUES(?,?,?,?,?,?,?,?,?,?)").run("old",record.title,record.description,record.category,"evergreen","2020-01-01","2020-01-01",1600,"[]",packed);
 const bad={ARCHIVE,COVERS:{get:async()=>({text:async()=>"corrupt"}),put:async()=>{}}};
 await assert.rejects(archiveOld(bad),/verification failed/);
 assert.equal(db.prepare("SELECT body FROM articles WHERE slug='old'").get().body,packed);
 assert.equal((await archiveOld({ARCHIVE,COVERS})).storage,"R2");
 assert.match(db.prepare("SELECT body FROM articles WHERE slug='old'").get().body,/^r2:article-archive\//);
 assert.equal((await worker.fetch(new Request("https://tanishqsingh.in/blogs/articles/old/"),{ARCHIVE,COVERS})).status,200);
});
test("structured tables are semantic, cited and bounded; API content fails reader policy",async()=>{
 const {cleanStructuredParagraph,readerPolicy,evidenceBrief}=await import("./worker.mjs");
 const text="This comparison explains the differences between two options with an accessible source-backed interpretation.";
 const para=cleanStructuredParagraph({text,sources:["S1"],table:[["Option","Meaning"],["One","First choice"]]},["S1"]);
 assert.ok(para.table);assert.match(tableHtml(para.table),/<table/);
 assert.equal(cleanStructuredParagraph({text,sources:["S1"],table:[["One","Two"],["Only one"]]},["S1"]),null);
 assert.throws(()=>readerPolicy({title:"API documentation for a reader",description:"Summary",sources:[],sections:[]}),/Reader policy/);
 const brief=JSON.parse(evidenceBrief([{id:"S1",text:"A relevant statement about backups. A useful context paragraph.",url:"https://support.apple.com/"}],"backups"));
 assert.match(brief[0].text,/backups/);
});
test("model failover never retries authorization, quota or billing errors",async()=>{
 const {missingModel}=await import("./worker.mjs");
 assert.equal(missingModel(new Error("Model not found")),true);
 assert.equal(missingModel(new Error("Model not found due to quota exceeded")),false);
 assert.equal(missingModel(new Error("429 rate limit")),false);
 assert.equal(missingModel(new Error("model unavailable")),false);
 assert.equal(missingModel(new Error("5028: @cf/meta/llama-3.1-8b-instruct-fp8 was deprecated on 2026-11-20")),true);
 assert.equal(missingModel(new Error("4006: daily free allocation exhausted")),false);
});

test("truncated structured drafts retain only finished, explicitly cited sections",async()=>{
 const {structuredDraftSections}=await import("./worker.mjs");
 const text="A meaningful source-backed paragraph with enough reader-relevant detail to be retained for independent review.";
 const good={text,sources:["S1"]},bad={text:text+" Other claim.",sources:["S99"]};
 const first={heading:"Useful detail",paragraphs:[good,bad]};
 const partial='{"sections":['+JSON.stringify(first)+',{"heading":"Unfinished","paragraphs":[{"text":"cut';
 assert.deepEqual(structuredDraftSections(partial,["S1"]),[{heading:"Useful detail",paragraphs:[good]}]);
 const one='{"heading":"Useful detail","paragraphs":['+JSON.stringify(good)+',{"text":"unfinished';
 assert.deepEqual(structuredDraftSections(one,["S1"],true),[{heading:"Useful detail",paragraphs:[good]}]);
 assert.deepEqual(structuredDraftSections('{"sections":[{"heading":"Missing","paragraphs":[{"text":"cut',["S1"]),[]);
});

test("quota failure stops the entire generation attempt and never approves a draft",async()=>{
 const db=new DatabaseSync(":memory:");db.exec(readFileSync(new URL("./schema.sql",import.meta.url),"utf8"));
 const ARCHIVE={prepare(q){return {bind(...p){const st=db.prepare(q);return {first:async()=>st.get(...p)||null,all:async()=>({results:st.all(...p)}),run:async()=>st.run(...p)}}}},batch:async ops=>Promise.all(ops.map(op=>op.run()))};
 const {generate}=await import("./worker.mjs");
 let calls=0;
 const env={ARCHIVE,AI:{run:async()=>{if(++calls===1)return {response:Array.from({length:8},(_,i)=>"Distinct evidence-backed reader question "+(i+1)+" supported by S1").join("\n")};throw Error("Workers AI quota exhausted");}}};
 await assert.rejects(generate(env,{evergreen:true,sources:[{title:"Time Machine backup",url:"https://support.apple.com/en-us/104984",publisher:"Apple Support",date:new Date().toISOString().slice(0,10),primary:true,text:"Distinct documentary evidence for fixture testing only. ".repeat(30)}]}),/quota exhausted/);
 assert.equal(calls,2);
 assert.equal(db.prepare("SELECT count(*) n FROM attempts").get().n,1);
 assert.equal(db.prepare("SELECT count(*) n FROM articles").get().n,0);
 assert.equal((await status(env,false)).aiQuotaBlocked,true);
 assert.equal((await status(env,false)).attemptsAvailable,0);
});

 test("missing blog routes retain 404, noindex and branded recovery controls",async()=>{
 const env={BLOG:{get:async()=>null}};
 for(const path of ["/blogs/anything","/blogs/random/","/blogs/articles/missing/"]){
  const r=await worker.fetch(new Request("https://tanishqsingh.in"+path),env);
  assert.equal(r.status,404);const html=await r.text();
  assert.match(html,/<meta name="robots" content="noindex,follow">/);
  assert.match(html,/<p class="error-code grad-text" aria-hidden="true">404<\/p>/);
  assert.match(html,/<h1 id="error-title">Blog not found<\/h1>/);
  assert.match(html,/<a class="btn btn-primary" href="\/blogs\/">Return to Insights<\/a>/);
  assert.match(html,/<a class="btn btn-ghost" href="\/">Back to Home<\/a>/);
  assert.match(html,/class="site-header"/);assert.match(html,/class="site-footer"/);
  assert.match(html,/href="#main">Skip to content/);
 }
});

test("neuron ledger reserves atomically, reconciles token usage, shares cover quota, and resets by UTC day",async()=>{
 const {budgetedAI,neuronCost,aiWindow}=await import("./worker.mjs");
 const db=new DatabaseSync(":memory:");db.exec(readFileSync(new URL("./schema.sql",import.meta.url),"utf8"));
 const ARCHIVE={prepare(q){return {bind(...p){const st=db.prepare(q);return {first:async()=>st.get(...p)||null,all:async()=>({results:st.all(...p)}),run:async()=>st.run(...p)}}}}};
 let calls=0;const env={ARCHIVE,AI:{run:async()=>{calls++;return {response:"ok",usage:{prompt_tokens:100,completion_tokens:100}}}}};
 const day=new Date("2027-01-02T00:30:00Z"),next=new Date("2027-01-03T00:30:00Z"),model="@cf/openai/gpt-oss-120b";
 assert.equal(aiWindow(day),7500);assert.equal(aiWindow(new Date("2027-01-02T16:00:00Z")),7500);
 await budgetedAI(env,model,{messages:[{role:"user",content:"test"}]},1000,0,day);
 assert.equal(Number(db.prepare("SELECT value FROM scheduler_state WHERE name='ai-neurons:2027-01-02'").get().value),neuronCost(model,100,100));
 db.prepare("UPDATE scheduler_state SET value='7490' WHERE name='ai-neurons:2027-01-02'").run();
 await assert.rejects(budgetedAI(env,model,{messages:[{role:"user",content:"test"}]},1000,0,day),/quota deferred/);
 await budgetedAI(env,"image-model",{},0,105,day);
 assert.equal(Number(db.prepare("SELECT value FROM scheduler_state WHERE name='ai-neurons:2027-01-02'").get().value),7595);
 db.prepare("UPDATE scheduler_state SET value='8895' WHERE name='ai-neurons:2027-01-02'").run();
 const race=await Promise.allSettled([budgetedAI(env,"image-model",{},0,105,day),budgetedAI(env,"image-model",{},0,105,day)]);
 assert.equal(race.filter(x=>x.status==="fulfilled").length,1);
 assert.equal(calls,3);
 await budgetedAI(env,model,{messages:[{role:"user",content:"test"}]},1000,0,next);
 assert.equal(calls,4);
});

 test("provider quota codes 3036 and 4006 block further inference until next UTC day",async()=>{
 const {budgetedAI}=await import("./worker.mjs");
 for(const code of [3036,4006]){
 const db=new DatabaseSync(":memory:");db.exec(readFileSync(new URL("./schema.sql",import.meta.url),"utf8"));
 const ARCHIVE={prepare(q){return {bind(...p){const st=db.prepare(q);return {first:async()=>st.get(...p)||null,all:async()=>({results:st.all(...p)}),run:async()=>st.run(...p)}}}}};
 let calls=0;const env={ARCHIVE,AI:{run:async()=>{if(++calls===1)throw Error(String(code));return {response:"ok",usage:{prompt_tokens:10,completion_tokens:10}}}}};
 const day=new Date("2027-01-02T00:30:00Z"),next=new Date("2027-01-03T00:30:00Z"),model="@cf/openai/gpt-oss-120b";
 await assert.rejects(budgetedAI(env,model,{},16,0,day),new RegExp(String(code)));
 assert.ok(db.prepare("SELECT value FROM scheduler_state WHERE name='ai-block:2027-01-02'").get());
 await assert.rejects(budgetedAI(env,model,{},16,0,day));assert.equal(calls,1);
 await budgetedAI(env,model,{},16,0,next);assert.equal(calls,2);db.close();
 }
 });
