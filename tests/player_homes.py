"""Render each player home through the game kit in an isolated browser page."""
from pathlib import Path
from shutil import which

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
HTML = (ROOT / 'index.html').read_text(encoding='utf-8')


def section(start, end):
    offset = HTML.index(start)
    return HTML[offset:HTML.index(end, offset)]


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('google-chrome') or which('chromium'))
        page = browser.new_page()
        for script in ('road-art.js', 'my-place.js'):
            page.add_script_tag(path=ROOT / script)
        page.add_script_tag(content='\n'.join([
            section('const parkSizes=', '</script>'),
            'let DARK=0, lightsOn=false;',
            section('function applyEmission(', 'function spriteBox('),
            section('const homeSprites=', 'function paintButton('),
        ]))
        page.evaluate("""() => {
          const seen = new Set();
          for (const [style, design] of BBPlace.designs.entries()) {
            for (let turn = 0; turn < 4; turn++) {
              const id = design.name + ' view ' + turn;
              DARK = 0;
              lightsOn = false;
              const sprite = playerHouseSprite(turn, {style});
              const canvas = spriteImg(sprite, false);
              const day = canvas.toDataURL();
              if (seen.has(day)) throw Error(id + ' repeats a previous view');
              seen.add(day);
              if (sprite.fx !== 1 || sprite.fy !== 1) throw Error(id + ' footprint changed');
              const {width, height} = canvas;
              const rgba = canvas.getContext('2d').getImageData(0, 0, width, height).data;
              const panes = [];
              for (let i = 3; i < rgba.length; i += 4) {
                if (!rgba[i]) continue;
                const x = ((i - 3) / 4) % width;
                const rgb = (rgba[i-3]<<16) | (rgba[i-2]<<8) | rgba[i-1];
                const y = Math.floor((i-3)/4/width);
                if (design.name === 'Ironbark' && (rgb === 0x77C4D2 || rgb === 0xA2E4EC))
                  panes.push([x,y]);
                if ((design.name === 'Wattle House' || design.name === 'Reef Edge') &&
                    y < sprite.gMinY && rgb === 0xFFF2D7)
                  throw Error(id + ' has exposed linen trim above the eaves');
                if (x === 0 || x === width - 1 || rgba[i] !== 255)
                  throw Error(id + ' has clipped or partially transparent pixels');
              }
              if (design.name === 'Ironbark') {
                // The mean pane height on each side of the window follows the wall.
                const mean = (points,axis) => points.reduce((n,p)=>n+p[axis],0)/points.length;
                const cx = mean(panes,0);
                const left = panes.filter(([x])=>x<cx), right = panes.filter(([x])=>x>cx);
                const slope = (mean(right,1)-mean(left,1))/(mean(right,0)-mean(left,0));
                if (!Number.isFinite(slope) || Math.abs(slope-(turn%2 ? -.5 : .5)) > .1)
                  throw Error(id + ' has a flat or reversed gable window');
              }
              for (const part of ['wall', 'roof', 'trim']) {
                const other = (design[part] + 6) % 12;
                const painted = playerHouseSprite(turn, {style, [part]:other});
                if (painted.img.toDataURL() === day) throw Error(id + ' ignores ' + part);
              }
              DARK = 1;
              lightsOn = true;
              if (!sprite.emission.length || spriteImg(sprite, false).toDataURL() === day)
                throw Error(id + ' lacks night lighting');
            }
          }
        }""")
        browser.close()
    print('PASS: player home rotations, pixel edges, paint channels and night lighting')


if __name__ == '__main__':
    main()
