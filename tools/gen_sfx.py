# Procedurally synthesised sound effects (numpy). Original work, released CC0.
import numpy as np, wave, os, subprocess, sys
SR=44100; rng=np.random.default_rng(7)
OUT=sys.argv[1]; os.makedirs(OUT,exist_ok=True)
def t(d): return np.arange(int(SR*d))/SR
def env(n,a=0.005,d=0.1,sus=0.0,r=0.1):
    e=np.zeros(n); na=int(a*SR); nd=int(d*SR); nr=int(r*SR)
    e[:na]=np.linspace(0,1,na,endpoint=False)
    e[na:na+nd]=np.linspace(1,sus,nd,endpoint=False)
    rest=n-na-nd; 
    if rest>0: e[na+nd:]=sus*np.exp(-np.arange(rest)/max(1,nr))
    return e
def lp(x,fc):
    a=np.exp(-2*np.pi*fc/SR); y=np.zeros_like(x); s=0.0
    for i in range(len(x)): s=(1-a)*x[i]+a*s; y[i]=s
    return y
def lpf(x,fc):  # fast FFT filter
    X=np.fft.rfft(x); f=np.fft.rfftfreq(len(x),1/SR); X[f>fc]=0; return np.fft.irfft(X,len(x))
def hpf(x,fc):
    X=np.fft.rfft(x); f=np.fft.rfftfreq(len(x),1/SR); X[f<fc]=0; return np.fft.irfft(X,len(x))
def bpf(x,a,b): return hpf(lpf(x,b),a)
def noise(d): return rng.standard_normal(int(SR*d))
def sine(f,d): return np.sin(2*np.pi*f*t(d))
def at(buf,x,when):
    i=int(when*SR); e=min(len(buf),i+len(x)); 
    if e>i: buf[i:e]+=x[:e-i]
def norm(x,g=0.8): m=np.abs(x).max(); return x/m*g if m>0 else x
def loopify(x,xf=0.5):
    n=int(xf*SR); y=x[:-n].copy(); y[:n]=y[:n]*np.linspace(0,1,n)+x[-n:]*np.linspace(1,0,n); return y
def save(name,x):
    x=np.clip(x,-1,1); fn=f'{OUT}/{name}.wav'
    with wave.open(fn,'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x*32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i',fn,'-c:a','libvorbis','-q:a','3',f'{OUT}/{name}.ogg'],check=True); os.remove(fn)
def thump(f0=120,d=0.25,drop=0.5): 
    tt=t(d); return np.sin(2*np.pi*(f0*(1-drop*tt/d))*tt)*np.exp(-tt*14)
def knock(n=3,gap=0.18):
    b=np.zeros(int(SR*(gap*n+0.4)))
    for i in range(n):
        x=(thump(180,0.12,0.4)*1.0+bpf(noise(0.12),300,2500)*np.exp(-t(0.12)*40)*0.6); at(b,x,0.02+i*gap+rng.uniform(-0.01,0.01))
    return b
def step(kind):
    d=0.22; n=noise(d)
    if kind=='wood': x=bpf(n,150,1800)*np.exp(-t(d)*30)+thump(110,d,.3)*0.7
    elif kind=='concrete': x=bpf(n,800,5000)*np.exp(-t(d)*45)*0.8+thump(90,d,.2)*0.4
    elif kind=='gravel':
        x=np.zeros(int(SR*d)); 
        for k in range(18): at(x,hpf(noise(0.02),2000)*np.exp(-t(0.02)*100),rng.uniform(0,0.17))
        x*=0.6
    else: x=lpf(n,500)*np.exp(-t(d)*35)*0.8
    return x
def steps(kind,n=6,gap=0.5):
    b=np.zeros(int(SR*(gap*n+0.3)))
    for i in range(n): at(b,step(kind)*rng.uniform(0.7,1),0.05+i*gap+rng.uniform(-0.03,0.03))
    return b
def door_open():
    d=1.4; b=np.zeros(int(SR*d)); f=300+120*np.sin(2*np.pi*t(d)*2.5)*np.linspace(1,.3,len(b))+np.linspace(0,150,len(b))
    cr=np.sin(2*np.pi*np.cumsum(f)/SR)*0.25*np.abs(noise(d)).clip(0,1.5)*(np.sin(np.pi*t(d)/d)**2)
    b+=cr; at(b,thump(70,0.2)*0.5+bpf(noise(0.2),200,1500)*np.exp(-t(0.2)*40),0.02); return b
def door_close():
    b=np.zeros(int(SR*0.8)); at(b,thump(65,0.5,.5)*1.0+np.pad(bpf(noise(0.3),100,1200)*np.exp(-t(0.3)*22)*0.7,(0,int(SR*0.5)-int(SR*0.3))),0.02); return b
def rain(d=8):
    n=noise(d); x=bpf(n,1500,9000)*0.5+lpf(n,600)*0.15
    for k in range(int(d*60)): at(x,hpf(noise(0.006),3000)*np.exp(-t(0.006)*600)*rng.uniform(0.2,0.8),rng.uniform(0,d-0.01))
    return loopify(x*(1+0.2*np.sin(2*np.pi*t(d)*0.3)))
def wind(d=8):
    n=noise(d); x=bpf(n,200,900)*(0.5+0.5*np.sin(2*np.pi*t(d)*0.23+1)**2)+bpf(noise(d),500,1500)*0.3*(0.5+0.5*np.sin(2*np.pi*t(d)*0.37)**2)
    return loopify(x)
def thunder():
    d=5; n=lpf(noise(d),180); e=np.exp(-t(d)*0.7)*(0.6+0.4*np.sin(2*np.pi*t(d)*3.1)**2); 
    b=n*e; at(b,hpf(noise(0.3),400)*np.exp(-t(0.3)*12)*0.5,0.05); return b
def horn(f=410,d=0.7):
    tt=t(d); x=(np.sign(np.sin(2*np.pi*f*tt))+np.sign(np.sin(2*np.pi*f*1.26*tt)))*0.3; return lpf(x,3500)*env(len(tt),0.01,0.02,1,0.05)*np.minimum(1,(d-tt)/0.03)
def phone_ring():
    b=np.zeros(int(SR*3)); 
    for k in range(2):
        tt=t(0.9); x=np.sin(2*np.pi*(1+0.5*np.sign(np.sin(2*np.pi*20*tt)))*880*tt)*0.5; x*=np.minimum(1,(0.9-tt)/0.02); at(b,x,k*1.4)
    return b
def notify():
    b=np.zeros(int(SR*0.8)); at(b,sine(880,0.3)*np.exp(-t(0.3)*8),0); at(b,sine(1320,0.5)*np.exp(-t(0.5)*7),0.12); return b
def doorbell():
    b=np.zeros(int(SR*2)); 
    for i,(f,w) in enumerate(((659,0),(523,0.6))): at(b,(sine(f,1.3)+0.4*sine(f*2.76,1.3))*np.exp(-t(1.3)*3.5),w)
    return b
def glass():
    b=np.zeros(int(SR*1.5)); 
    for f in (2400,3180,4100): b+=sine(f,1.5)*np.exp(-t(1.5)*(5+f/1000))*0.3
    at(b,hpf(noise(0.01),3000),0); return b
def pour():
    d=2.5; n=noise(d); mod=1+0.8*np.sin(2*np.pi*np.cumsum(500+300*np.sin(2*np.pi*t(d)*3))/SR); x=bpf(n,800,4000)*(0.4+0.3*mod)*env(len(n),0.1,0.1,1,0.2)*np.minimum(1,(d-t(d))/0.2)
    return x
def applause(d=4):
    x=np.zeros(int(SR*d))
    for k in range(int(d*140)): at(x,bpf(noise(0.03),1000,6000)*np.exp(-t(0.03)*120)*rng.uniform(0.3,1),rng.uniform(0,d-0.03))
    return x*np.minimum(1,t(d)/0.5)*np.minimum(1,(d-t(d))/0.8)
def murmur(d=8):
    x=np.zeros(int(SR*d))
    for k in range(14):
        f=rng.uniform(110,260); tt=t(d); vib=np.sin(2*np.pi*np.cumsum(f*(1+0.08*np.sin(2*np.pi*tt*rng.uniform(1.5,4))))/SR)
        syl=(0.5+0.5*np.sin(2*np.pi*tt*rng.uniform(2,5)+rng.uniform(0,6)))**3
        x+=lpf(vib+0.5*np.sin(2*np.pi*np.cumsum(2*f*(1+0.05*np.sin(tt*3)))/SR),2500)*syl*0.15
    x+=bpf(noise(d),300,3000)*0.05
    return loopify(x)
def birds(d=6):
    x=np.zeros(int(SR*d))
    for k in range(9):
        w=rng.uniform(0.2,d-1); f0=rng.uniform(2200,4200)
        for j in range(rng.integers(2,5)):
            dd=0.09; tt=t(dd); f=f0*(1+0.35*np.sin(np.pi*tt/dd*rng.uniform(1,2)))
            at(x,np.sin(2*np.pi*np.cumsum(f)/SR)*np.sin(np.pi*tt/dd)**1.5*0.3,w+j*0.12)
    return x
def crickets(d=8):
    x=np.zeros(int(SR*d))
    for c in range(3):
        base=rng.uniform(4300,5200)
        for k in range(int(d*14)):
            tt=t(0.035); at(x,sine(base,0.035)*np.sin(np.pi*tt/0.035)*0.1,(k/14)+c*0.021+(0.0 if k%4 else 0.0))
    return loopify(x+noise(d)*0.0)
def generator(d=6):
    tt=t(d); x=sum(np.sin(2*np.pi*f*tt)*a for f,a in ((48,.5),(96,.35),(144,.2),(192,.1)))*(1+0.25*np.sin(2*np.pi*tt*12))+lpf(noise(d),700)*0.15
    return loopify(x)
def bell():
    b=np.zeros(int(SR*3)); 
    for f,a in ((440,1),(1180,.6),(1760,.4),(2420,.25)): b+=sine(f,3)*np.exp(-t(3)*(1.5+f/900))*a*0.4
    return b
def typing(d=3):
    b=np.zeros(int(SR*d)); k=0.0
    while k<d-0.1: at(b,hpf(noise(0.03),1500)*np.exp(-t(0.03)*140)*0.8+thump(900,0.03,0)*0.2,k); k+=rng.uniform(0.07,0.2)
    return b
def coin_cash():
    b=np.zeros(int(SR*1.2)); at(b,bpf(noise(0.05),1500,6000)*np.exp(-t(0.05)*60),0); 
    for f,w in ((2093,0.08),(3136,0.16)): at(b,sine(f,0.9)*np.exp(-t(0.9)*6)*0.5,w)
    return b
def engine(d=5):
    tt=t(d); f=40+4*np.sin(2*np.pi*tt*3); ph=np.cumsum(f)/SR*2*np.pi
    x=sum(np.sin(ph*k)*a for k,a in ((1,.5),(2,.4),(3,.3),(4,.2),(6,.1)))*(1+0.4*np.sin(ph*0.5*4))+lpf(noise(d),500)*0.2
    return loopify(x)
def whoosh():
    d=0.8; n=noise(d); x=bpf(n,300,3000)*np.sin(np.pi*t(d)/d)**2; return hpf(x,200)
def thud(): 
    b=np.zeros(int(SR*0.6)); at(b,thump(80,0.5,.6)+np.pad(lpf(noise(0.15),400)*np.exp(-t(0.15)*25)*0.6,(0,int(SR*0.5)-int(SR*0.15))),0); return b
def shutter():
    b=np.zeros(int(SR*0.4)); at(b,bpf(noise(0.02),1500,7000)*np.exp(-t(0.02)*120),0); at(b,bpf(noise(0.03),800,5000)*np.exp(-t(0.03)*80)*0.8,0.09); return b
def alarm(d=2.4):
    tt=t(d); f=900+400*np.sign(np.sin(2*np.pi*2*tt)); return np.sign(np.sin(2*np.pi*np.cumsum(f)/SR))*0.3
def siren(d=4):
    tt=t(d); f=700+350*np.sin(2*np.pi*tt*0.5); return lpf(np.sign(np.sin(2*np.pi*np.cumsum(f)/SR)),4000)*0.35
def footsteps_run(): return steps('concrete',8,0.27)
def cough_none(): return None
def fire(d=6):
    x=lpf(noise(d),500)*0.3
    for k in range(int(d*18)): at(x,bpf(noise(0.012),1500,7000)*np.exp(-t(0.012)*300)*rng.uniform(0.2,1),rng.uniform(0,d-0.02))
    return loopify(x)
def keys_jingle():
    b=np.zeros(int(SR*1.2))
    for k in range(9): at(b,(sine(rng.uniform(3000,5500),0.3)+bpf(noise(0.3),3000,9000)*0.5)*np.exp(-t(0.3)*14)*0.3,k*0.07+rng.uniform(0,0.02))
    return b
def zipper_none(): return None
S={ 'knock-door':knock(),'knock-fast':knock(5,0.11),'footsteps-wood':steps('wood'),'footsteps-concrete':steps('concrete'),'footsteps-gravel':steps('gravel'),
 'footsteps-run':footsteps_run(),'door-open-creak':door_open(),'door-close':door_close(),'rain-loop':rain(),'wind-loop':wind(),'thunder':thunder(),
 'car-horn':horn(),'car-horn-double':np.concatenate([horn(410,0.25),np.zeros(int(SR*0.12)),horn(410,0.5)]),'phone-ring':phone_ring(),'notification':notify(),
 'doorbell':doorbell(),'glass-clink':glass(),'pour-water':pour(),'applause':applause(),'crowd-murmur-loop':murmur(),'birds-loop':birds(),
 'crickets-night-loop':crickets(),'generator-hum-loop':generator(),'church-bell':bell(),'keyboard-typing':typing(),'cash-register':coin_cash(),
 'engine-idle-loop':engine(),'whoosh':whoosh(),'thud':thud(),'camera-shutter':shutter(),'alarm-beep':alarm(),'siren':siren(),'fire-crackle-loop':fire(),'keys-jingle':keys_jingle()}
for k,v in S.items(): save(k,norm(v,0.7)); print(k)
