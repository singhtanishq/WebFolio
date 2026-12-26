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
