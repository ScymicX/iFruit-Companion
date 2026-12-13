import asyncio,json,tempfile
from homeassistant.core import HomeAssistant,callback
from custom_components.ifruit_companion import Client,DOMAIN,build,digest
from aiohttp.web import HTTPUnauthorized,HTTPConflict
class Req:
 headers={"X-iFruit-Key":"test"}
 async def json(self):return self.payload
async def run():
 with tempfile.TemporaryDirectory() as d:
  h=HomeAssistant(d)
  api=Client(h)
  cfg={"color":"blue","pages":[[dict(type="heading",label="Room"),dict(type="toggle",label="Light",id="light.test"),dict(type="slider",label="Dim",id="light.test"),dict(type="button",label="Next")]]}
  cfg["pages"]*=2
  h.data[DOMAIN]=dict(data=dict(config=cfg,hash=digest("test")))
  h.states.async_set("light.test","on",{"brightness":128})
  actions=[]
  @callback
  def record(call): actions.append((call.service,dict(call.data)))
  for name in ("toggle","turn_on","turn_off"): h.services.async_register("light",name,record)
  req=Req()
  async def query(**kw):
   req.payload=kw
   return json.loads((await api.post(req)).text)
  shape=(await query(setup=True))["shape"]
  v=await query(shape=shape)
  assert v["texts"][2:5]==["On","Dim","50"],v
  for i in range(4):
   await asyncio.sleep(.21)
   v=await query(shape=shape,rev=v["rev"],action=i)
  assert v["page"]==1 and actions[0][0]=="toggle" and actions[1][1]["brightness_pct"]==40 and actions[2][1]["brightness_pct"]==60
  for kw in [dict(shape=shape,action=0,rev="expired"),dict(shape=shape,action=8,rev=v["rev"])]:
   try:await query(**kw);assert False
   except HTTPConflict:pass
  req.headers={}
  try:await query(setup=True);assert False
  except HTTPUnauthorized:pass
  print("HA OK",actions)
asyncio.run(run())
