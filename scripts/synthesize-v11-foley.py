"""Original short foley cues. No samples, instruments, or external data."""
from pathlib import Path
from math import pi
from collections import OrderedDict
from scipy.signal import butter, sosfilt
import numpy as np
import json, wave

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets" / "sounds"
SR = 48000
RNG = np.random.default_rng(20261210)
CUES = OrderedDict()

def clock(seconds):
    return np.arange(round(SR * seconds), dtype=np.float64) / SR

def band(t, low, high):
    f = butter(2, [low, high], btype='bandpass', fs=SR, output='sos')
    v = sosfilt(f, RNG.standard_normal(t.size))
    return v / max(1e-9, v.std())

def envelope(t, attack, decay):
    return np.minimum(t / max(attack, 1/SR), 1) ** 1.4 * np.exp(-t / decay)

def bed(t, a, lo, hi, attack, decay):
    return a * band(t, lo, hi) * envelope(t, attack, decay)

def resonances(t, modes, bend=0., attack=.0009):
    out = np.zeros_like(t)
    for hz, a, decay in modes:
        # A slight pitch settling models a physical transient rather than a held tone.
        phase = 2*pi*hz*(t + bend*.014*(1-np.exp(-t/.014)))
        out += a * np.sin(phase + RNG.uniform(0,.6)) * envelope(t, attack, decay)
    return out

def add(dst, offset, src, amp=1):
    i = round(offset * SR)
    n = min(src.size, dst.size-i)
    if n>0:
        dst[i:i+n] += src[:n] * amp

def mechanism(t, body=1., bright=1., size=1.):
    return (resonances(t, [(332*size,.46*body,.012), (777*size,.19*body,.008),
                           (1480*size,.08*bright,.006), (2430*size,.039*bright,.004)], .019)
            + bed(t,.28*bright,1350,9500,.00038,.004) + bed(t,.10*body,185,940,.001,.013))

def wood(t, size=1., force=1.):
    return force*(resonances(t, [(295*size,.38,.027), (562*size,.18,.020), (934*size,.075,.010),
                                (1411*size,.052,.007), (2266*size,.021,.005)], -.028)
                  + bed(t,.125,770,4350,.0011,.006) + bed(t,.025,160,440,.0012,.018))

def air(t, lo, hi, intensity, tip=.48):
    p = t / max(t[-1],.001)
    curve = np.sin(pi*p**tip)**2
    a = band(t,lo,hi)
    b = band(t,lo*1.48,min(hi*1.2,11700))
    sweep = (np.clip(p*1.9-.2,0,1))
    return intensity*curve*(a*(1-sweep)+b*sweep)

def cloth(t, weight=1.):
    return weight*(bed(t,.19,324,1440,.013,.033)+bed(t,.032,1240,4820,.006,.024))

def finish(name, label, category, t, x, peak_db):
    # Subsonic removal, two quiet short room reflections, and a clean ending.
    f = butter(2, 82, 'highpass', fs=SR, output='sos')
    x = sosfilt(f,x)
    raw = x.copy()
    add(x,.012,raw,.086)
    add(x,.029,raw,.043)
    taper = min(480,x.size//9)
    x[-taper:] *= .5 + .5*np.cos(np.linspace(0,pi,taper))
    x *= 10**(peak_db/20)/max(1e-9,np.abs(x).max())
    CUES[name]=(label,category,x)

t=clock(.245); x=np.zeros_like(t)
add(x,.001,mechanism(clock(.14),.86,1,1.13))
add(x,.031,mechanism(clock(.12),.56,1.22,.91),.73)
add(x,.059,bed(clock(.13),.10,850,7350,.008,.019),.76)
add(x,.093,mechanism(clock(.085),.36,.69,1.36),.33)
finish("shutter","Shutter & flash","Equipment",t,x,-11.5)

t=clock(.255); x=wood(t,.79,1.1)+bed(t,.20,790,11100,.00032,.011)
add(x,.006,mechanism(clock(.13),.81,.83,.86),.48)
add(x,.029,wood(clock(.12),.91,.32))
finish("clap","Clapperboard contact","Equipment",t,x,-10.5)

t=clock(.505); x=air(t,380,3790,.050,.6)
for i,at in enumerate([.006,.045,.076,.104,.131,.161,.193,.229,.270,.318,.379]):
    add(x,at,mechanism(clock(.067),.27,.34,.83+i*.035),(.71 if i%3==0 else .37)*(1-at*1.58))
finish("reel","Film transport start","Equipment",t,x,-15.5)

t=clock(.190); x=bed(t,.052,550,3340,.010,.037)
for i,at in enumerate([.002,.028,.080]):
    add(x,at,mechanism(clock(.096),.52+i*.16,.30,.91-i*.09),.49+i*.15)
finish("reelStop","Film transport stop","Equipment",t,x,-15.5)

t=clock(.304); x=air(t,420,4300,.065,.60)
for i,at in enumerate([.017,.071,.115,.159,.206]):
    add(x,at,mechanism(clock(.077),.14,.28,1.11),.58-i*.089)
finish("spin","Bearing rotation","Equipment",t,x,-18.5)

t=clock(.318); x=air(t,480,4450,.10,1.04)
add(x,.151,resonances(clock(.152),[(498,.18,.049),(898,.125,.036),(1685,.06,.024)],.003,attack=.009),.53)
add(x,.191,mechanism(clock(.101),.32,.49,1.22),.40)
finish("material","Lighting gel change","Equipment",t,x,-17)

t=clock(.107); x=mechanism(t,.46,.55,1.20)
add(x,.017,mechanism(clock(.073),.35,.29,1.28),.32)
finish("interface","Tactile selection","Interface",t,x,-19.5)

t=clock(.090); x=mechanism(t,.26,.33,1.38)*.8+cloth(t,.32)
finish("ui","Quiet button press","Interface",t,x,-21)

t=clock(.185); x=bed(t,.12,628,2630,.014,.036)
add(x,.024,mechanism(clock(.123),.38,.35,.90),.62)
finish("monitor","Monitor latch","Interface",t,x,-18.5)

t=clock(.172); x=mechanism(t,.24,.58,1.53)
add(x,.019,resonances(clock(.139),[(642,.16,.039),(1229,.068,.025),(1997,.024,.015)],.001,.006),.47)
finish("focus","Focus confirmation","Interface",t,x,-20)

t=clock(.392); x=air(t,330,4950,.083,.73)
add(x,.111,cloth(clock(.193),.37))
add(x,.198,mechanism(clock(.146),.39,.40,.80),.65)
finish("screenOpen","Screening room open","Screening",t,x,-16.6)

t=clock(.269); x=air(t,590,4750,.073,.54)
add(x,.086,mechanism(clock(.13),.47,.27,1.18),.62)
finish("screenClose","Screening room close","Screening",t,x,-17.4)

t=clock(.476); x=air(t,280,3800,.09,.81)
add(x,.088,wood(clock(.20),.96,.49))
add(x,.196,resonances(clock(.26),[(452,.19,.087),(676,.11,.073),(1391,.030,.059)],.002,.017),.62)
finish("stageOpen","Marcel’s stage opens","Characters",t,x,-15.7)

t=clock(.166); x=wood(t,1.29,.54)+cloth(t,.47)
add(x,.013,mechanism(clock(.109),.32,.18,.88),.44)
finish("woodJoint","Marcel’s joint catches","Characters",t,x,-18)

t=clock(.167); x=wood(t,.78,.64)+bed(t,.17,108,1260,.002,.026)
add(x,.015,wood(clock(.104),1.16,.41),.56)
finish("marchStep","Marcel’s wooden footfall","Characters",t,x,-17.4)

t=clock(.543); x=air(t,1025,6330,.040,.84)
add(x,.009,wood(clock(.135),1.26,.27))
add(x,.043,resonances(clock(.46),[(524,.25,.104),(1045,.072,.061),(1691,.035,.051)],.002,.011),.64)
add(x,.128,resonances(clock(.37),[(781,.193,.095),(1579,.047,.055),(2520,.017,.038)],.003,.013),.72)
finish("catFound","Geralt discovery","Characters",t,x,-16.4)

t=clock(.625); x=air(t,483,4160,.065,1.08)
add(x,.026,cloth(clock(.188),.68))
add(x,.079,wood(clock(.182),1.06,.58))
for i,at in enumerate([.167,.232,.283,.331,.379]):
    add(x,at,bed(clock(.094),.23-i*.033,355+i*140,2480+i*195,.0018,.014),.8)
finish("catEscape","Cardboard spring and dash","Characters",t,x,-15.6)

t=clock(.407); x=air(t,715,3960,.034,.78)
add(x,.014,resonances(clock(.36),[(524,.244,.091),(788,.113,.087),(1049,.051,.064),(1759,.024,.043)],.002,.013),.61)
add(x,.062,resonances(clock(.31),[(661,.168,.099),(991,.054,.061),(1998,.025,.045)],-.003,.018),.48)
finish("catHeart","Geralt’s heart eyes","Characters",t,x,-18.3)

bank = []
spans = {}
pos = 0
for name,(label,category,value) in CUES.items():
    pcm = np.rint(value*32764).astype("<i2")
    assert pcm[-1]==0 and np.abs(pcm).max()<15000
    gap = np.zeros(576,dtype="<i2")
    spans[name] = {"label": label, "category": category, "offset": pos/SR, "duration": pcm.size/SR}
    pos += pcm.size+gap.size
    bank += [pcm,gap]
ASSETS.mkdir(parents=True,exist_ok=True)
with wave.open(str(ASSETS/"v11-foley.wav"),"wb") as f:
    f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR)
    f.writeframes(np.concatenate(bank).tobytes())
(ASSETS/"v11-foley.json").write_text(json.dumps(spans, ensure_ascii=False, indent=2) + "\n")
print(f"{len(CUES)} original cues; {pos/SR:.3f} s mono PCM; {2*pos+44:,} bytes")
template = ROOT / "scripts" / "v11-sound-engine.js.in"
if template.is_file():
    engine = template.read_text().replace('__CUES__',json.dumps(spans,separators=(',',':'),ensure_ascii=False))
    (ROOT / "cinematic-audio.js").write_text(engine)
