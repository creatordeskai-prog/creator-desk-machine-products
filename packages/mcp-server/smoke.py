import json,os,pathlib,select,subprocess
p=pathlib.Path.cwd()
env={k:v for k,v in os.environ.items() if k not in ('CREATOR_DESK_API_KEY', 'X402_PRIVATE_KEY','NPM_TOKEN','NODE_AUTH_TOKEN')}
env['npm_config_cache']=str(p/'.npm-cache')
q=subprocess.Popen(['npx','--offline','--ignore-scripts','-y','--package='+str(p/'creatordeskai-mcp-server-0.1.0.tgz'),'mcp-server'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,env=env)
def send(msg):
  q.stdin.write(json.dumps({'jsonrpc':'2.0',**msg})+'\n')
  q.stdin.flush()
def receive(msgid):
  if not select.select([q.stdout],[],[],35)[0]: raise RuntimeError('Timeout')
  raw=q.stdout.readline()
  if not raw: raise RuntimeError(q.stderr.read())
  msg=json.loads(raw)
  assert msg['id']==msgid and 'error' not in msg, msg
  return msg['result']
try:
  send(dict(id=1,method='initialize',params=dict(protocolVersion='2025-03-26',capabilities={},clientInfo=dict(name='npx-smoke',version='0.1.0'))))
  init=receive(1)
  assert 'tools' in init['capabilities'] and init['serverInfo']['name']=='Creator Desk AI'
  send(dict(method='notifications/initialized'))
  send(dict(id=2,method='tools/list',params={}))
  tools=receive(2)['tools']
  names=[t['name'] for t in tools]
  assert len(names)==len(set(names))>=10 and 'creator_desk_check_broken_links' in names and 'creator_desk_verify_completion' in names
  print('PASS npx boot via tarball, initialize, tools/list against live service:',len(names),'unique tools; no calls, credentials, signatures, or spend.')
finally:
  q.stdin.close()
  try:
    q.wait(timeout=5)
  except subprocess.TimeoutExpired:
    q.terminate()
    q.wait(timeout=5)
  errors=q.stderr.read()
  if errors: print(errors.strip())
