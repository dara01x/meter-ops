import re,base64
d='/tmp/claude-0/-home-user/474c46ef-2d5a-53f5-aa56-bbc912a6b45d/scratchpad/'
src=open(d+'p6/network.v3.src.html').read()
head=src[:src.index('/* ===== phase 6')]
page=src[src.index('</style>'):src.index('<script>')]
head=re.sub(r'^.*?<meta name="claude:viewport-fit-sides"','<title>Meter Ops Offline</title>\n<meta name="claude:search" content="A design review page for the offline mode of a smart meter field app. It shows a phone mockup where a field supervisor keeps working without internet: records and photos are saved on the phone in an outbox and sent by themselves when the internet returns, in Arabic or English.">\n<meta name="claude:viewport-fit-sides"',head,flags=re.S)
page=page.replace('<div class="seg" role="group" aria-label="Device"><button id="v-desk"></button><button id="v-phone"></button></div>','')
html=head+open(d+'p16/p16.css').read()+page+'<script>\n{\nconst LOGO = "data:image/svg+xml;base64,__LOGO__";\n__ICONS__\n'+open(d+'p16/p16.js').read()+'\n}\n</script>\n'
html=html.replace('__BASECSS__',open(d+'p6/base.css').read()).replace('__ICONS__',open(d+'p4/icons.js').read())
html=html.replace('__LOGO__',base64.b64encode(open('/home/user/meter-ops/public/brand/logo-mark-light.svg','rb').read()).decode())
open('/home/user/meter-ops/docs/artifacts/phase-16-offline.html','w').write(html)
html=html.replace('__RUDAW__',base64.b64encode(open('/home/user/meter-ops/public/fonts/rudaw/rudawregular2.ttf','rb').read()).decode())
open(d+'p16/meter-ops-offline.html','w').write(html)
