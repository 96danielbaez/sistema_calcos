"use strict";
function text(v){return String(v||"").replace(/<[^>]*>/g," ").replace(/&nbsp;|&#160;/gi," ").replace(/&amp;/gi,"&").replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/\s+/g," ").trim();}
function safeUrl(raw){
 let u; try{u=new URL(String(raw||"").trim());}catch{throw new Error("Pegá una URL válida.");}
 const h=u.hostname.toLowerCase();
 if(u.protocol!=="https:"||u.username||u.password||u.port||!h.includes(".")||/^(localhost|.*\.local|.*\.localhost)$/i.test(h)||/^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)) throw new Error("Por seguridad, solo se permiten enlaces HTTPS públicos.");
 return u;
}
function price(v){
 if(typeof v==="number")return Number.isFinite(v)&&v>0?v:null;
 let s=String(v||"").replace(/[^\d,.-]/g,""); if(!s)return null;
 if(s.includes(",")&&s.includes("."))s=s.lastIndexOf(",")>s.lastIndexOf(".")?s.replace(/\./g,"").replace(",","."):s.replace(/,/g,"");
 else if(s.includes(","))s=s.replace(",","."); else if(/^\d{1,3}(\.\d{3})+$/.test(s))s=s.replace(/\./g,"");
 const n=Number(s);return Number.isFinite(n)&&n>0?n:null;
}
function extract(html){
 const metas=html.match(/<meta\b[^>]*>/gi)||[]; const m={};
 for(const tag of metas){const a={};for(const x of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))a[x[1].toLowerCase()]=x[2]??x[3]??x[4]??"";const k=(a.property||a.name||a.itemprop||"").toLowerCase();if(k)m[k]=a.content||"";}
 let found=null;
 const walk=o=>{if(!o||typeof o!=="object"||found)return;if(Array.isArray(o)){o.forEach(walk);return;}const t=Array.isArray(o["@type"])?o["@type"]:[o["@type"]];if(t.some(x=>String(x).toLowerCase()==="product")){const offers=Array.isArray(o.offers)?o.offers:[o.offers];for(const f of offers||[]){const p=price(f?.price??f?.lowPrice);if(p){found={nombre:text(o.name),precio:p,moneda:f.priceCurrency||"",metodo:"JSON-LD"};break;}}}Object.values(o).forEach(walk);};
 for(const s of html.match(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi)||[]){try{walk(JSON.parse(s.replace(/^<script[^>]*>/i,"").replace(/<\/script>$/i,"")));}catch{}if(found)break;}
 if(found?.nombre&&found.precio)return found;
 const h1=(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)||[])[1]||"";
 const name=text(m["og:title"]||m["twitter:title"]||h1);
 const p=price(m["product:price:amount"]||m["og:price:amount"]||m.price);
 if(name&&p)return{nombre:name.slice(0,120),precio:p,moneda:m["product:price:currency"]||"",metodo:"Metadatos"};
 const tag=(html.match(/<(?:span|div|p|strong)[^>]*(?:class|itemprop)=["'][^"']*(?:price|precio)[^"']*["'][^>]*>[\s\S]{0,500}?<\/(?:span|div|p|strong)>/i)||[])[0]||"";
 const amount=text(tag).match(/(?:\$|ARS\s*)\s*([\d.,]+)/i);
 if(name&&amount&&price(amount[1]))return{nombre:name.slice(0,120),precio:price(amount[1]),moneda:"ARS",metodo:"HTML"};
 throw new Error("No pude detectar con seguridad el nombre y el precio. Puede que la tienda cargue los datos con JavaScript o use una estructura no reconocida.");
}
async function extraerProducto(raw){
 const u=safeUrl(raw);const r=await fetch(u.toString(),{headers:{"User-Agent":"Mozilla/5.0 (compatible; SistemaCalcos/1.0)",Accept:"text/html,application/xhtml+xml"},redirect:"manual",signal:AbortSignal.timeout(15000)});
 if(r.status>=300&&r.status<400)throw new Error("La tienda redirigió la consulta. Pegá el enlace final del producto.");
 if(!r.ok)throw new Error("La tienda no permitió consultar la página (HTTP "+r.status+").");
 if(!/^text\/(html|xhtml)\b/i.test(r.headers.get("content-type")||""))throw new Error("El enlace no devolvió una página HTML.");
 const html=await r.text();if(html.length>5000000)throw new Error("La página es demasiado grande para analizarla.");
 return{...extract(html),dominio:u.hostname.toLowerCase(),sitioWeb:u.origin,urlEjemplo:u.toString()};
}
module.exports={extraerProducto,safeUrl};