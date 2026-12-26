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
