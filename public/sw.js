const VERSION = "zain-serenity-pwa-v4";
const STATIC_CACHE = VERSION + "-static";
const PAGE_CACHE = VERSION + "-public-pages";
const IMAGE_CACHE = VERSION + "-images";
const DATA_CACHE = VERSION + "-public-data";
const OFFLINE_URL = "/offline";
const PRECACHE=[OFFLINE_URL,"/brand/pwa-icon.svg","/brand/zain-serenity-mark.svg","/brand/zain-serenity-logo.svg","/brand/zain-serenity-logo-dark.svg"];
const PRIVATE_PREFIXES=["/api/","/workspace","/platform","/admin","/login","/register","/forgot-password","/reset-password","/my-bookings","/my-wishlist","/my-preferences","/notifications","/account","/book/","/booking"];
self.addEventListener("install",event=>{event.waitUntil(caches.open(STATIC_CACHE).then(cache=>cache.addAll(PRECACHE)).then(()=>self.skipWaiting()));});
self.addEventListener("activate",event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>!key.startsWith(VERSION)).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));});
async function trimCache(name,max){const cache=await caches.open(name);const keys=await cache.keys();if(keys.length>max)await Promise.all(keys.slice(0,keys.length-max).map(key=>cache.delete(key)));}
async function staleWhileRevalidate(request,name,max){const cache=await caches.open(name);const cached=await cache.match(request);const network=fetch(request).then(response=>{if(response.ok||response.type==="opaque")void cache.put(request,response.clone()).then(()=>trimCache(name,max));return response;}).catch(()=>cached);return cached||network;}
async function networkFirstPage(request){const cache=await caches.open(PAGE_CACHE);try{const response=await fetch(request);const control=response.headers.get("Cache-Control")||"";const type=response.headers.get("Content-Type")||"";const path=new URL(request.url).pathname;const publicRoute=path==="/"||path==="/properties"||path.startsWith("/properties/")||["/about","/contact","/privacy","/terms","/offline"].includes(path);if(response.ok&&response.type==="basic"&&type.includes("text/html")&&publicRoute&&!/private/i.test(control)){await cache.put(request,response.clone());await trimCache(PAGE_CACHE,60);}return response;}catch{return(await cache.match(request))||(await caches.match(OFFLINE_URL))||Response.error();}}
self.addEventListener("fetch",event=>{const request=event.request;if(request.method!=="GET")return;const url=new URL(request.url);if(url.origin!==self.location.origin){const trustedImageHost=url.hostname==="res.cloudinary.com"||url.hostname.endsWith(".supabase.co")||url.hostname==="images.unsplash.com";if(request.destination==="image"&&trustedImageHost)event.respondWith(staleWhileRevalidate(request,IMAGE_CACHE,180));return;}
 if(url.pathname==="/api/public/properties"&&!url.searchParams.has("checkIn")&&!url.searchParams.has("checkOut")){event.respondWith(staleWhileRevalidate(request,DATA_CACHE,30));return;}
 if(PRIVATE_PREFIXES.some(prefix=>url.pathname.startsWith(prefix)))return;
 if(url.pathname.startsWith("/_next/static/")||url.pathname.startsWith("/brand/")){event.respondWith(staleWhileRevalidate(request,STATIC_CACHE,220));return;}
 if(url.pathname.startsWith("/images/")||url.pathname.startsWith("/_next/image")||request.destination==="image"){event.respondWith(staleWhileRevalidate(request,IMAGE_CACHE,180));return;}
 if(request.mode==="navigate")event.respondWith(networkFirstPage(request));
});