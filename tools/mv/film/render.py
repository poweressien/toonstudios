import glob,shutil,sys,base64,os,subprocess,threading,functools,http.server,time,numpy as np
from playwright.sync_api import sync_playwright
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
os.chdir(os.path.dirname(os.path.abspath(__file__)))
for g_ in glob.glob('../../../site/*/mv-*.glb')+glob.glob('../../../site/animations/anim_m_[123].glb')+['../../../site/props/'+n+'.glb' for n in ('ferrari-458','danfo-bus','kv-sedan','kv-sedan-sports','kn-car-suv-luxury','kn-car-taxi')]:shutil.copy(g_,'.')
SONG=os.environ.get('SONG') or sys.exit('set SONG to the path of your mp3')
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory='.'));threading.Thread(target=srv.serve_forever,daemon=True).start()
x=np.frombuffer(subprocess.run(f"ffmpeg -v error -i \"{SONG}\" -ac 1 -af highpass=f=300,lowpass=f=3000 -ar 24000 -f f32le -",shell=True,capture_output=True).stdout,np.float32)
e=np.array([np.sqrt((x[i:i+1000]**2).mean()) for i in range(0,len(x),1000)]);e=list(map(float,e/np.percentile(e,95)))
os.makedirs('f',exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    g=b.new_page();g.on('pageerror',lambda m:print(m));g.on('console',lambda m:m.type=='error' and print(m.text))
    g.goto(f'http://127.0.0.1:{srv.server_port}/index.html');g.wait_for_function('window.ready',timeout=120000);g.evaluate('e=>setEnv(e)',e)
    start=time.time()
    frames=[int(float(a)*24) for a in sys.argv[2:]] if sys.argv[1]=='still' else range(int(67.76*24))
    for i in frames:
        fn=f'f/{i:05d}.jpg' if sys.argv[1]!='still' else f's{i:05d}.jpg'
        if sys.argv[1]!='still' and (os.path.exists(fn) and os.path.getsize(fn)>5000):continue
        open(fn,'wb').write(base64.b64decode(g.evaluate(f'draw({i/24})').split(',')[1]))
        if time.time()-start>280:break
    print('done to',i,(time.time()-start))
