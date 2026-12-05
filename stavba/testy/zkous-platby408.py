import asyncio, json, re, sys, threading, http.server, functools
from playwright.async_api import async_playwright
ROOT='/tmp/t408/web'
def serve():
    h=functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    class Q(h.func):
        def log_message(self,*a): pass
        def do_GET(self):
            if self.path.split('?')[0].split('#')[0]=='/pricing': self.path='/pricing.html'
            return super().do_GET()
    srv=http.server.ThreadingHTTPServer(('127.0.0.1',8408), functools.partial(Q, directory=ROOT)); srv.serve_forever()
threading.Thread(target=serve,daemon=True).start()
def nastav(zapnuto):
    p=ROOT+'/js/platby.js'; s=open('/home/claude/nothings-me/web/js/platby.js',encoding='utf-8').read()
    s=s.replace("zapnuto: false,","zapnuto: %s,"%('true' if zapnuto else 'false'),1)
    s=re.sub(r"token: '[^']*',","token: 'test_abc',",s,1)
    s=re.sub(r"rocni: '[^']*',","rocni: 'pri_rok',",s,1); s=re.sub(r"mesicni: '[^']*'","mesicni: 'pri_mes'",s,1)
    open(p,'w',encoding='utf-8').write(s)
FAKE="""window.Paddle={Environment:{set:function(e){window.__env=e}},Initialize:function(o){window.__init=o},Checkout:{open:function(o){window.__open=o}}};"""
chyb=0
def ok(co,podm,navic=''):
    global chyb
    if not podm: chyb+=1
    print(('OK   ' if podm else 'FAIL ')+co+('' if podm else ' | '+str(navic)))
async def strana(b, hash='', muj='zoli'):
    ctx=await b.new_context(viewport={'width':1200,'height':900})
    p=await ctx.new_page()
    async def fs(route):
        if 'denik/zoli' in route.request.url: await route.fulfill(status=200, content_type='application/json', body=json.dumps({'fields':{'uid':{'stringValue':'AbCdEfGhIjKlMnOpQrStUv1234'}}}))
        else: await route.fulfill(status=404, body='{}')
    await p.route('https://firestore.googleapis.com/**', fs)
    await p.route('https://cdn.paddle.com/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
    await p.route('https://static.cloudflareinsights.com/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=''))
    await p.add_init_script("try{%s}catch(e){}" % ("localStorage.setItem('nothings-muj-denik','%s')"%muj if muj else "localStorage.clear()"))
    await p.goto('http://127.0.0.1:8408/pricing'+hash); await p.wait_for_timeout(700)
    return ctx,p
async def main():
    async with async_playwright() as pw:
        b=await pw.chromium.launch(executable_path='/usr/bin/google-chrome')
        # 1) vypnuto, bez #zkouska-plateb: nic
        nastav(False); ctx,p=await strana(b)
        ok('vypnuto: žádné tlačítko platby', await p.locator('.c-tl-platba').count()==0); await ctx.close()
        # 2) vypnuto + #zkouska-plateb: tlačítka, beta rámeček zůstane
        ctx,p=await strana(b,'#zkouska-plateb')
        t=await p.locator('.c-tl-platba').text_content()
        ok('zkouška: tlačítko ročně', t=='Choose yearly · $36', t)
        await p.click('label[for=obdobi-mesic]'); t=await p.locator('.c-tl-platba').text_content()
        ok('přepnutí na měsíčně mění text', t=='Choose monthly · $4', t)
        ok('bez Pay once, řádek pro deník', await p.locator('.c-jednou-tl, .c-jednou').count()==0 and 'For nothings.cz.' in (await p.locator('.c-platba-pro').text_content()), await p.locator('.c-platba-pro').text_content())
        ok('zkouška: rámeček beta zůstává', await p.locator('.c-beta').is_visible())
        await p.click('.c-tl-platba'); await p.wait_for_timeout(300)
        o=await p.evaluate('({env:window.__env,init:window.__init,open:window.__open})')
        ok('Paddle: sandbox, token, měsíční cena, customData', o['env']=='sandbox' and o['init']['token']=='test_abc' and o['open']['items'][0]['priceId']=='pri_mes' and o['open']['customData']=={'jmeno':'zoli','uid':'AbCdEfGhIjKlMnOpQrStUv1234'} and o['open']['settings']['displayMode']=='overlay', o)
        ok('successUrl do deníku', o['open']['settings']['successUrl']=='https://nothings.cz/#moje', o['open']['settings'])
        await p.click('label[for=obdobi-rok]'); await p.click('.c-tl-platba'); await p.wait_for_timeout(200)
        ok('ročně: pri_rok', await p.evaluate('window.__open.items[0].priceId')=='pri_rok')
        await p.screenshot(path='/tmp/t408/pricing-zkouska.png', full_page=False, clip={'x':0,'y':500,'width':1200,'height':900})
        await ctx.close()
        # 3) zapnuto: beta skrytá
        nastav(True); ctx,p=await strana(b)
        ok('zapnuto: tlačítko a beta skrytá', await p.locator('.c-tl-platba').count()==1 and not await p.locator('.c-beta').is_visible()); await ctx.close()
        # 4) bez deníku v prohlížeči: nic
        ctx,p=await strana(b, muj='')
        ok('bez deníku: nic', await p.locator('.c-tl-platba').count()==0); await ctx.close()
        # 5) neznámý deník (Firestore 404): nic
        ctx,p=await strana(b, muj='neznamy')
        ok('neznámý deník: nic', await p.locator('.c-tl-platba').count()==0); await ctx.close()
        await b.close()
    print('CHYB:',chyb); sys.exit(1 if chyb else 0)
asyncio.run(main())
