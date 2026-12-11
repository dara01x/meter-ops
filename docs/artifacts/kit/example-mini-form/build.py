import base64
d='/tmp/claude-0/-home-user/474c46ef-2d5a-53f5-aa56-bbc912a6b45d/scratchpad/p-enc/'
h=open(d+'page.html').read()
h=h.replace('__APPCSS__',open('/home/user/smart-meter-ops/style.css').read()).replace('__JS__',open(d+'enc.js').read())
h=h.replace('__LOGO__',base64.b64encode(open('/home/user/meter-ops/public/brand/logo-mark-light.svg','rb').read()).decode())
open('/home/user/meter-ops/docs/artifacts/mini-encroachment-payments.html','w').write(h)
h=h.replace('__RUDAW__',base64.b64encode(open('/home/user/meter-ops/public/fonts/rudaw/rudawregular2.ttf','rb').read()).decode())
open(d+'enc-payments.html','w').write(h)
