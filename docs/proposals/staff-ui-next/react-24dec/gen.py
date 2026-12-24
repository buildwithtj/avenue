#!/usr/bin/env python3
"""[PROPOSED] React staff portal, round 4, 24 Dec 2026. Writes index.html (clickable). Sample data only.
One idea: pick a tile, work through one list. No reports or charts here: those are in Power BI."""
import re, pathlib
HERE = pathlib.Path(__file__).resolve().parent
A = HERE.parents[3] / 'apps/member-spfx/src/webparts/avenuePortal/assets'
LOGO = re.search(r"'(<svg.*?</svg>)'", (A / 'clientLogo.generated.ts').read_text(), re.S).group(1)
P = {'find':'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l4.5 4.5','dash':'M4 11l8-7 8 7v9h-5v-6H9v6H4z','res':'M5 10h14v9H5zM3 10h18M9 10V7a3 3 0 0 1 6 0v3','cal':'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
 'chk':'M6 5h12v16H6zM9 3h6v4H9zM9 14l2 2 4-4','mem':'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-4 3-6 6-6s6 2 6 6M16 5a3 3 0 0 1 0 6M18 14c2 1 3 3 3 6','add':'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-4 3-6 6-6s6 2 6 6M19 8v6M16 11h6',
 'doc':'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6','pay':'M3 6h18v12H3zM3 10h18','bell':'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5h4','msg':'M4 5h16v12H9l-5 4z','evt':'M5 21V4h13l-3 4.5 3 4.5H5','sto':'M4 4h16v5H4zM5 9v11h14V9M10 13h4',
 'temp':'M10 13V5a2 2 0 0 1 4 0v8a4 4 0 1 1-4 0zM12 9v7','set':'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4','warn':'M12 4l9 16H3zM12 10v4M12 17v.5','more':'M5 12h.01M12 12h.01M19 12h.01','l':'M14 6l-6 6 6 6','r':'M10 6l6 6-6 6','ok':'M5 12.5l4.5 4.5L19 7.5'}
ic = lambda n, c='': f'<svg class="i {c}" viewBox="0 0 24 24" aria-hidden="true"><path d="{P[n]}"/></svg>'
btn = lambda t, c='line': f'<button class="btn {c}">{t}</button>'
w = lambda t, c: f'<em class="{c}">{t}</em>'

# Every module of the staff app today, except Reports and Insights (Power BI).
NAV = [('Daily Work',[('dash','Dashboard'),('res','Reservations'),('cal','Calendar'),('chk','Check-Ins')]),
       ('Members',[('mem','Members'),('add','Onboarding'),('doc','Compliance'),('pay','Payments'),('msg','Messages')]),
       ('Facility',[('bell','Notices'),('evt','Events'),('sto','Storage'),('temp','Sensors'),('set','Setup')])]
GO = {'Dashboard':'dashboard','Calendar':'calendar','Check-Ins':'checkins'}
def side(on):
    h = f'<aside class="side"><div class="logo">{LOGO}</div>'
    for g, xs in NAV:
        h += f'<p>{g}</p>' + ''.join(f'<a class="nv{" on" if t==on else ""}"' + (f' data-go="{GO[t]}"' if t in GO else '') + f'>{ic(k)}{t}</a>' for k,t in xs)
    return h + '</aside>'
def app(on, h1, sub, acts, body):
    return f'<div class="app">{side(on)}<main><header><div><h1>{h1}</h1><p>{sub}</p></div>{acts}</header>{body}</main></div>'

C = {'Magnolia &amp; Rye Catering':0,'Olive &amp; Thyme Catering':1,'Harbor Street Bakery':2,'Little Fern Kitchen':3,'Sunrise Foods':4,'Cedar Lane Events':5,'Copper Pot Meals':1,'Juniper Juice Co.':3,'Hearth &amp; Rye':2,'Blue Door Pastry':5,'Tamarind Table':4}
def av(n): p = [x for x in re.sub('&amp;','',n).split() if x[0].isalpha()]; return f'<span class="av a{C[n]}">{p[0][0]}{p[1][0]}</span>'
# One row shape for every list: who, what, state, action.
def row(n, sub, mid, mid2, st, c, acts): return f'<li>{av(n)}<div><b>{n}</b><span>{sub}</span></div><div><b class="r">{mid}</b><span>{mid2}</span></div>{w(st,c)}<div class="acts">{acts}</div></li>'
AD = btn('Decline') + btn('Approve','ink')
def stage(k): return '<i class="stg">' + ''.join(f'<u class="{"d" if i<k else "n" if i==k else ""}"></u>' for i in range(3)) + '</i>'
LISTS = [
 ('pend','res','Pending Reservations','warn',[
  row('Olive &amp; Thyme Catering','Gas Stove #1','Today','12:00 PM – 3:00 PM','Conflict','bad',btn('Decline')+btn('Review','ink')),
  row('Harbor Street Bakery','Convection Oven (Upper)','Sun, Dec 27','6:00 AM – 11:00 AM','Available','ok',AD),
  row('Little Fern Kitchen','Flat Top Gas Grill #1','Mon, Dec 28','2:00 PM – 6:00 PM','Available','ok',AD),
  row('Sunrise Foods','Gas Stove #2','Wed, Dec 30','8:00 AM – 12:00 PM','Available','ok',AD)]),
 ('conf','warn','Conflicts','bad',[
  row('Olive &amp; Thyme Catering','With Magnolia &amp; Rye Catering','Today','12:00 PM – 1:00 PM','Gas Stove #1','bad',btn('Review','ink'))]),
 ('newm','add','New Member Requests','warn',[
  row('Copper Pot Meals','Meal prep','Dec 23','Sent','To review','warn',btn('Review','ink')),
  row('Juniper Juice Co.','Beverages','Dec 22','Sent','To review','warn',btn('Review','ink'))]),
 ('onbo','mem','Members Onboarding','',[
  row('Hearth &amp; Rye',stage(0),'Documents','Step 1 of 3','5 missing','bad',btn('Open')),
  row('Blue Door Pastry',stage(0),'Documents','Step 1 of 3','2 missing','warn',btn('Open')),
  row('Tamarind Table',stage(1),'Inspection','Step 2 of 3','To schedule','warn',btn('Open'))]),
 ('pays','pay','Outstanding Payments','bad',[
  row('Sunrise Foods','Membership','$450.00','Due Dec 15','Overdue','bad',btn('Open Invoice')),
  row('Little Fern Kitchen','Storage','$75.00','Due Dec 20','Overdue','bad',btn('Open Invoice'))]),
 ('docs','doc','Expired Compliance Documents','bad',[
  row('Sunrise Foods','Certificate of Insurance','Dec 18','Expired','Expired','bad',btn('Open')),
  row('Harbor Street Bakery','Business License','Dec 20','Expired','Expired','bad',btn('Open')),
  row('Little Fern Kitchen','FSM Certificate','Dec 22','Expired','Expired','bad',btn('Open'))]),
 ('msgs','msg','Messages','warn',[
  row('Magnolia &amp; Rye Catering','Can we add one more shelf in January?','Today','9:12 AM','Open','warn',btn('Reply','ink')),
  row('Harbor Street Bakery','The hood light above station 2 is out.','Today','8:40 AM','Open','warn',btn('Reply','ink')),
  row('Olive &amp; Thyme Catering','Request Assistance','Dec 23','4:15 PM','Open','warn',btn('Reply','ink'))])]
tiles = '<div class="tiles" role="tablist">' + ''.join(f'<button role="tab" class="ti {c}{" on" if not i else ""}" data-t="{k}"><strong>{len(r)}</strong><span>{t}</span></button>' for i,(k,_,t,c,r) in enumerate(LISTS)) + '</div>'
lists = ''.join(f'<section class="pn ls" id="{k}"{" hidden" if i else ""}><div class="hd"><h2>{t}</h2><a>View All</a></div><ul class="rows">{"".join(r)}</ul></section>' for i,(k,_,t,c,r) in enumerate(LISTS))
DAY = [('6:00 AM','9:30 AM','Harbor Street Bakery','Convection Oven (Upper)','Checked out','mut','past'),('9:00 AM','1:00 PM','Magnolia &amp; Rye Catering','Gas Stoves #1 and #2','In the kitchen','ok','now'),
 ('11:00 AM','2:00 PM','Sunrise Foods','Flat Top Gas Grill #2','Approved','mut',''),('3:00 PM','6:00 PM','Little Fern Kitchen','Gas Stove #2','Approved','mut',''),('6:00 PM','9:00 PM','Cedar Lane Events','Dining Room','Approved','mut','')]
day = f'<section class="pn day"><div class="hd"><h2>Reservations for the Day</h2><a data-go="calendar">Open Calendar</a></div><ol>' + ''.join(f'<li class="{s}"><div class="tm"><b>{a}</b><span>{b}</span></div><div><b>{n}</b><span>{e}</span></div>{w(t,c)}</li>' for a,b,n,e,t,c,s in DAY) + '</ol></section>'
post = f'<section class="pn post"><div class="hd"><h2>Post a Notice</h2></div><div class="in">Heading</div><div class="in ta">Write to members</div><div class="pf"><div class="seg"><b>All Members</b><span>One Member</span></div>{btn("Publish","ink")}</div></section>'
dash = app('Dashboard','Good morning, Samia','Thursday, December 24, 9:38 AM EST',btn('Reserve for a Member','ink'),f'{tiles}<div class="work">{lists}</div><div class="two">{day}{post}</div>')

S = {'M':'Magnolia &amp; Rye','H':'Harbor Street','S':'Sunrise Foods','O':'Olive &amp; Thyme','L':'Little Fern','E':'Cedar Lane'}
EV = {1:'aM',3:'aH aS',5:'aO',8:'aL',10:'aH aM aS',12:'aE',15:'aH',17:'aM aL',19:'aS',22:'aM',24:'xO aH aM',26:'aM aE aS',27:'pH aL',28:'pL aS aM',29:'aH aO',30:'pS aH',31:'aM'}
cells = ''.join(f'<span class="dow">{d}</span>' for d in 'Sun Mon Tue Wed Thu Fri Sat'.split())
for i in range(35):
    n = i-1; real = 1<=n<=31
    cells += f'<div class="{"" if real else "off"}{" tod" if n==24 else ""}"><b>{n if real else n+30 if n<1 else n-31}</b>' + ''.join(f'<i class="{e[0]}">{S[e[1]]}</i>' for e in EV.get(n,'').split()) + ('<small>+3 more</small>' if n==24 else '') + '</div>'
key = '<div class="key"><span><i class="p"></i>Pending</span><span><i class="a"></i>Approved</span><span><i class="x"></i>Conflict</span></div>'
dl = lambda t,n,e,st,c,x='': f'<li class="{c}"><div class="l1"><b>{t}</b>{w(st,c)}</div><b class="nm">{n}</b><span>{e}</span>{x}</li>'
dayp = '<section class="pn dp"><h2>Thursday, December 24</h2><ul>' + dl('12:00 PM – 3:00 PM','Olive &amp; Thyme Catering','Gas Stove #1','Conflict','bad',f'<div class="acts">{btn("Decline")}{btn("Review","ink")}</div>') + ''.join(dl(f'{a} – {b}',n,e,'Approved','ok') for a,b,n,e,*_ in DAY) + '</ul></section>'
cal = app('Calendar','Calendar','4 pending reservations',btn('Reserve for a Member','ink'),f'<div class="bar"><div class="mon"><button class="rb">{ic("l")}</button><h2>December 2026</h2><button class="rb">{ic("r")}</button></div>{key}<div class="seg"><b>Month</b><span>Week</span><span>Day by Equipment</span></div></div><div class="cw"><section class="pn cal">{cells}</section>{dayp}</div>')

CI = [('Magnolia &amp; Rye Catering','9:00 AM – 1:00 PM','1 to review','bad',1),('Sunrise Foods','11:00 AM – 2:00 PM','Not sent','warn',0),('Harbor Street Bakery','6:00 AM – 9:30 AM','All clear','ok',0),('Little Fern Kitchen','3:00 PM – 6:00 PM','Later today','mut',0)]
cil = '<section class="pn cil"><ul>' + ''.join(f'<li class="{"on" if o else ""}">{av(n)}<div><b>{n}</b><span>{t}</span></div>{w(s,c)}</li>' for n,t,s,c,o in CI) + '</ul></section>'
team = ''.join(f'<li><b>{n}</b><span>{t}</span>{w(s,c)}</li>' for n,t,s,c in [('Ana Cole','8:52 AM','All yes','ok'),('Ben Ortiz','8:55 AM','1 no','bad'),('Cara Lin','8:57 AM','All yes','ok'),('Dev Shah','9:06 AM','All yes','ok')])
sums = ''.join(f'<li><b>{n}</b>{w(s,c)}</li>' for n,s,c in [('Check-In Questions','1 no','bad'),('Dress Code &amp; Personal Readiness','All yes','ok'),('Facility Surfaces &amp; Cleanliness','All yes','ok'),('Equipment &amp; Temperature','In range','ok'),('Food Safety','All yes','ok')])
chk = app('Check-Ins','Check-Ins','1 answer to review','<div class="seg"><b>Today</b><span>Needs Follow-up (1)</span><span>All Checklists</span></div>',f'<div class="ck">{cil}<section class="pn dt"><div class="hd"><h2>Magnolia &amp; Rye Catering</h2>{w("In the kitchen","ok")}</div><div class="rv"><span>Ben Ortiz answered No</span><strong>Are you wearing slip-free shoes?</strong><div class="acts">{btn("Log Follow-up and Resolve","ink")}{btn("Message Member")}</div></div><div class="g2"><div><h3>Checked-In Team</h3><ul class="sm">{team}</ul></div><div><h3>Checklist</h3><ul class="sm">{sums}</ul><a>View All Answers</a></div></div></section></div>')

ph = f'<div class="ph"><div class="pt"><div class="logo">{LOGO}</div><h1>Good morning, Samia</h1><p>Thursday, December 24, 9:38 AM EST</p></div><section class="pn pl"><ul>' + ''.join(f'<li>{ic(i)}<b>{t}</b><strong class="{c}">{len(r)}</strong>{ic("r","ch")}</li>' for _,i,t,c,r in LISTS) + f'</ul></section>{day}<nav>' + ''.join(f'<span class="{"on" if not i else ""}">{ic(k)}{t}</span>' for i,(k,t) in enumerate([('dash','Home'),('res','Reservations'),('cal','Calendar'),('chk','Check-Ins'),('more','More')])) + '</nav></div>'

JS = '''const F=document.querySelectorAll(".frame"),show=h=>{F.forEach(f=>f.hidden=f.id!==h);scrollTo(0,0)};const [H,T]=location.hash.slice(1).split(":");show(H||"dashboard");
document.addEventListener("click",e=>{const g=e.target.closest("[data-go]"),t=e.target.closest(".ti");if(g)show(g.dataset.go);if(t){document.querySelectorAll(".ti").forEach(x=>x.classList.toggle("on",x===t));document.querySelectorAll(".ls").forEach(x=>x.hidden=x.id!==t.dataset.t)}});if(T)document.querySelector(`[data-t=${T}]`).click()'''
html = f'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>[PROPOSED] Staff portal</title><link href="https://fonts.googleapis.com/css2?family=Figtree:wght@400..700&display=block" rel="stylesheet"><style>{(HERE/"style.css").read_text()}</style></head><body>' + ''.join(f'<div class="frame" id="{i}" hidden>{x}</div>' for i,x in [('dashboard',dash),('calendar',cal),('checkins',chk),('phone',ph)]) + f'<script>{JS}</script></body></html>'
(HERE/'index.html').write_text(html)
