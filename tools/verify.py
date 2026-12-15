#!/usr/bin/env python3
"""Headless verification (Playwright + Chromium): console errors, 404s, zero-hero/empty-slot start, minimal battle HUD, landscape & portrait.
usage: python3 tools/verify.py   (serves the repo on a temp port)"""
import asyncio, json, os, subprocess, sys, time, threading, http.server, socketserver, functools
from playwright.async_api import async_playwright
ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')
OUT=os.environ.get('SHOTS','/tmp/shots'); os.makedirs(OUT,exist_ok=True)
H=functools.partial(http.server.SimpleHTTPRequestHandler,directory=ROOT)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
socketserver.TCPServer.allow_reuse_address=True
srv=socketserver.TCPServer(('127.0.0.1',0),functools.partial(Q,directory=ROOT)); port=srv.server_address[1]
threading.Thread(target=srv.serve_forever,daemon=True).start()
SIZES=[('land844',844,390,3),('land1280',1280,720,1),('port390',390,844,3)]
async def main():
    bad=0
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
        for name,w,h,dpr in SIZES:
            ctx=await b.new_context(viewport={'width':w,'height':h},device_scale_factor=dpr,has_touch=True,is_mobile=w<h or w<900)
            pg=await ctx.new_page(); errs=[]; f404=[]
            pg.on('console',lambda m,errs=errs: errs.append(m.text) if m.type=='error' else None)
            pg.on('pageerror',lambda e,errs=errs: errs.append(str(e)))
            pg.on('response',lambda r,f404=f404: f404.append(r.url) if r.status>=400 else None)
            await pg.goto(f'http://127.0.0.1:{port}/index.html'); await pg.wait_for_function("window.OB&&OB.game&&OB.game.mode==='prep'",timeout=20000)
            st=await pg.evaluate('OB.game.debug()'); print(name,'prep',json.dumps({k:st[k] for k in('heroes','slots','g','W','H','failed')}))
            assert st['heroes']==0 and all(s is None for s in st['slots']),'new save must have 0 heroes / empty slots'
            await pg.screenshot(path=f'{OUT}/{name}_prep.png')
            # open every panel once
            for btn,pnl in(('#btn-slots','#slots'),('#btn-skills','#skills')):
                await pg.click(btn); await pg.wait_for_timeout(350); await pg.screenshot(path=f'{OUT}/{name}_{pnl[1:]}.png'); await pg.click(f'{pnl} [data-act="close"]'); await pg.wait_for_timeout(150)
            # start battle
            await pg.click('#btn-start'); await pg.wait_for_timeout(5200)
            vis=await pg.evaluate("({prep:!document.querySelector('#prep').hidden,pause:!document.querySelector('#btn-pause').hidden,st:OB.game.debug()})")
            print(name,'battle',json.dumps(vis))
            assert not vis['prep'] and vis['pause'],'HUD must be minimal in battle'
            cx,cy=w/2,h/2
            for i in range(26):
                await pg.mouse.move(cx+((i%7)-3)*50,cy+((i%5)-2)*40); await pg.wait_for_timeout(110)
            await pg.screenshot(path=f'{OUT}/{name}_battle.png')
            await pg.mouse.dblclick(cx,cy+30); await pg.wait_for_timeout(300); await pg.screenshot(path=f'{OUT}/{name}_battle2.png')
            fin=await pg.evaluate('OB.game.debug()'); print(name,'after',json.dumps({k:fin[k] for k in('mode','wave','enemies','coins','errors')}))
            if errs or f404 or fin['errors'] or fin['failed']: bad+=1; print('PROBLEMS',name,errs[:5],f404[:5],fin['errors'][:2],fin['failed'][:3])
            await ctx.close()
        await b.close()
    srv.shutdown()
    print('VERIFY','FAIL' if bad else 'OK'); sys.exit(1 if bad else 0)
asyncio.run(main())
