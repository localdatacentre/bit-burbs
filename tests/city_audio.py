"""Render the game's street sounds with Web Audio in an isolated browser."""
from pathlib import Path
from shutil import which

from playwright.sync_api import sync_playwright


HTML = (Path(__file__).resolve().parents[1] / 'index.html').read_text(encoding='utf-8')
AUDIO = HTML[HTML.index('let actx = null'):HTML.index('/* Unlock Web Audio')]
SOUNDS = HTML[HTML.index('function sTone('):HTML.index('function buzz(')]


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('google-chrome') or which('chromium'))
        page = browser.new_page()
        render = """async ([cue, state='running', sound=true]) => {
          const rate=48000, ctx=new OfflineAudioContext(1,rate*2.6,rate);
          // Offline contexts begin suspended. Emulate the game's context state
          // while using the real oscillator, filter, gain and scheduling APIs.
          Object.defineProperty(ctx,'state',{value:state});
          const window={AudioContext:function(){return ctx;}}, S={sound,rewardSound:true};
          const performance={now:()=>100};
          """ + AUDIO + SOUNDS + """
          snd(cue);
          const samples=(await ctx.startRendering()).getChannelData(0);
          let peak=0, power=0, end=0;
          samples.forEach((v,i)=>{
            peak=Math.max(peak,Math.abs(v));
            power+=v*v;
            if(Math.abs(v)>.00001)end=i/rate;
          });
          // Count rising zero crossings over 60 ms windows in the siren.
          const pitch=[.19,.46,.85,1.41].map(t=>{
            let n=0;
            for(let i=Math.round((t-.03)*rate);i<(t+.03)*rate;i++)
              if(samples[i-1]<0&&samples[i]>=0)n++;
            return n/.06;
          });
          return {peak, power, end, pitch};
        }"""
        for cue, duration in [('bump', .32), ('coast', 1.97), ('passby', 1.11), ('radar', .20), ('stow', .27), ('chirp', .32),
                              ('pullaway', 1.53), ('police', 1.77),
                              ('ambulance', 1.87), ('firetruck', 2.37)]:
            data = page.evaluate(render, [cue])
            assert .002 < data['peak'] < .03, (cue, data)
            assert abs(data['end'] - duration) < .04, (cue, data)
            assert page.evaluate(render, [cue, 'running', False])['power'] == 0
            a, b, c, d = data['pitch']
            if cue == 'police':
                assert a > 980 and b < 730, data
            if cue == 'ambulance':
                assert a > 745 and b < 640 and c > 710 and d < 630, data
            if cue == 'firetruck':
                assert c > 920 and d < c, data
        assert page.evaluate(render, ['police', 'suspended'])['power'] == 0
        assert page.evaluate(render, ['police', 'interrupted'])['power'] == 0
        browser.close()
    print('PASS: ten street cues, volume, timing, distinct sirens and audio gating')


if __name__ == '__main__':
    main()
