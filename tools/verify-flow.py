#!/usr/bin/env python3
"""Flow test with a pre-populated save: soldiers on the castle, inspect/salvage UI, boon pick, defeat keeps rewards."""
import asyncio, json, os, sys, threading, socketserver, http.server, functools
from playwright.async_api import async_playwright
ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'); OUT=os.environ.get('SHOTS','/tmp/shots2'); os.makedirs(OUT,exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
socketserver.TCPServer.allow_reuse_address=True
srv=socketserver.TCPServer(('127.0.0.1',0),functools.partial(Q,directory=ROOT)); port=srv.server_address[1]; threading.Thread(target=srv.serve_forever,daemon=True).start()
cards=['melee_epic_1_fire','ranged_rare_2_fire','healer_legendary_1_tree','support_epic_3_light','ranged_mythical_1_light','melee_rare_3_rock','ranged_epic_2_dark','melee_rare_1_dark','healer_rare_2_fire','support_rare_1_rock']
save={'v':1,'coins':400,'shards':60,'crowns':0,'heroes':[{'id':i+1,'card':c,'lvl':1+(i%3),'lock':i==9} for i,c in enumerate(cards)],'slots':[1,2,3,4,5,6,7],'skills':{'C1':2,'A1':1,'E1':1},'unlocked':1,'stage':0,'best':{},'runs':2,'kills':0,'opts':{'sound':True,'touch':'offset'},'seenTip':True}
async def main():
    bad=0
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--no-sandbox'])
        for name,w,h,dpr in [('land844',844,390,3),('port390',390,844,3)]:
            ctx=await b.new_context(viewport={'width':w,'height':h},device_scale_factor=dpr,has_touch=True)
            await ctx.add_init_script("if(!localStorage.getItem('obsidian.save.v1'))localStorage.setItem('obsidian.save.v1',%s)"%json.dumps(json.dumps(save)))
            pg=await ctx.new_page(); errs=[]
            pg.on('console',lambda m,e=errs: e.append(m.text) if m.type=='error' else None); pg.on('pageerror',lambda x,e=errs: e.append(str(x)))
            await pg.goto(f'http://127.0.0.1:{port}/index.html'); await pg.wait_for_function("OB.game&&OB.game.mode==='prep'",timeout=20000); await pg.wait_for_timeout(500)
            await pg.screenshot(path=f'{OUT}/{name}_prep.png')
            await pg.click('#btn-slots'); await pg.wait_for_timeout(300)
            await pg.click('#sl-grid .card:nth-child(3)'); await pg.click('#sl-slots .slot:nth-child(2)'); await pg.wait_for_timeout(200)
            await pg.screenshot(path=f'{OUT}/{name}_slots.png')
            await pg.click('#sl-salv'); await pg.click('#sl-grid .card:nth-child(8)'); await pg.click('#sl-grid .card:nth-child(9)'); await pg.wait_for_timeout(200)
            await pg.screenshot(path=f'{OUT}/{name}_salvage.png')
            txt=await pg.inner_text('#sl-salvbar'); print(name,'salvage preview:',txt.replace('\n',' | ')[:110])
            await pg.click('[data-sv="no"]'); await pg.click('#slots [data-act="close"]')
            await pg.click('#btn-start'); await pg.wait_for_timeout(6500)
            for i in range(30): await pg.mouse.move(w/2+((i%9)-4)*40,h/2+((i%5)-2)*30); await pg.wait_for_timeout(100)
            await pg.screenshot(path=f'{OUT}/{name}_battle.png')
            c0=await pg.evaluate('OB.Save.data.coins')
            await pg.evaluate("""(()=>{const o=OB.Battle.prototype.emit;OB.Battle.prototype.emit=function(t,x){(window.__ev=window.__ev||[]).push(t+':'+this.wave+':'+this.state);return o.call(this,t,x)}})()""")
            # force wave clear -> boon
            await pg.evaluate("OB.game.battle.enemies.length=0;OB.game.battle.queue.length=0;OB.game.battle.waveClear()"); await pg.wait_for_timeout(300)
            assert await pg.is_visible('#boon'),'boon modal'
            await pg.screenshot(path=f'{OUT}/{name}_boon.png'); await pg.click('#bn-cards .boon >> nth=0'); await pg.wait_for_timeout(300)
            w2=await pg.evaluate('OB.game.battle.wave'); assert w2==2,'next wave after boon'
            # defeat keeps rewards
            await pg.wait_for_timeout(2500); print('PRE',await pg.evaluate('window.__ev'),await pg.evaluate("({w:OB.game.battle.wave,s:OB.game.battle.state,m:OB.game.mode,en:OB.game.battle.enemies.length,q:OB.game.battle.queue.length})")); await pg.evaluate("OB.game.battle.castle.hp=0"); await pg.wait_for_timeout(500)
            if not await pg.is_visible('#result'): print('DBG',await pg.evaluate("({s:OB.game.battle.state,m:OB.game.mode,hp:OB.game.battle.castle.hp,e:OB.game.errors,ev:OB.game.battle.ev.length})"),errs[:3])
            assert await pg.is_visible('#result'),'result modal'
            await pg.screenshot(path=f'{OUT}/{name}_result.png')
            kept=await pg.evaluate('OB.Save.data.coins'); print(name,'coins before/after defeat',c0,kept); assert kept>=c0
            await pg.click('#result [data-act="menu"]'); await pg.wait_for_timeout(300)
            await pg.click('#btn-recruit'); await pg.wait_for_timeout(300); await pg.screenshot(path=f'{OUT}/{name}_recruit.png')
            st=await pg.evaluate('OB.game.debug()'); print(name,'final',json.dumps({k:st[k] for k in('mode','heroes','errors','failed')}))
            if errs or st['errors'] or st['failed']: bad+=1; print('PROBLEMS',errs[:4],st['errors'][:2])
            await ctx.close()
        await b.close()
    srv.shutdown(); print('FLOW','FAIL' if bad else 'OK'); sys.exit(1 if bad else 0)
asyncio.run(main())
