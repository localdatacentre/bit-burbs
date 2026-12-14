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
          // Inspect the actual boxes and paving as well as the rendered pixels.
          // A gate must reach its own door, including on a rear-facing lot.
          function checkApproach(id, style, turn, sprite) {
            const [gate, wall] = [[7.5,12.25], [4.25,11], [4.25,11], [5.5,11.5]][style];
            const point = (u,v) => [[u,v], [16-v,u], [16-u,16-v], [v,16-u]][turn];
            const [x,y] = point(gate,wall);
            const entry = sprite.entrances[0];
            if (sprite.entrances.length !== 1 || entry.gate !== gate ||
                entry.x !== x/16 || entry.y !== y/16 ||
                entry.side !== ['front','left','back','right'][turn])
              throw Error(id + ' has a misplaced walking target');

            const boxes = [];
            let isPath;
            SPRK.render('player-home-' + turn, false, false, kit => {
              kit.playerPaint = BBPlace.materials({style});
              const {box,ground,door} = kit;
              kit.door = (face,b,u,w,...rest) => {
                const mid = (u+w/2)/2;
                const [dx,dy] = face===kit.L ? [b.x0+mid,b.y1] : [b.x1,b.y1-mid];
                if (dx!==x || dy!==y) throw Error(id + ' door misses the paving');
                door(face,b,u,w,...rest);
              };
              kit.box = (...args) => {
                const b = box(...args);
                boxes.push(b);
                return b;
              };
              kit.ground = (paint,open) => { isPath = open; ground(paint,open); };
            });
            const at = (u,v) => {
              const [a,b] = point(u,v);
              return boxes.filter(o => o.x0 <= a && a < o.x1 && o.y0 <= b && b < o.y1);
            };
            // Check a two-unit-wide route for gaps, obstructing posts and high steps.
            for (const u of [gate-1,gate,gate+1]) {
              let height = 0;
              for (let v=15.875; v>wall; v-=.25) {
                if (!isPath(...point(u,v))) throw Error(id + ' has disconnected paving');
                const next = Math.max(0,...at(u,v).filter(b=>b.z0<9).map(b=>b.z1));
                if (Math.abs(next-height)>1) throw Error(id + ' has an obstructed gate or stairs');
                height = next;
              }
            }
            // Follow each fence from the wall to the gate or opposite wall.
            function joined(z,...points) {
              for (let i=1;i<points.length;i++) {
                const [u,v] = points[i-1], [a,b] = points[i];
                const steps = 4*Math.hypot(a-u,b-v);
                for (let j=0;j<=steps;j++) {
                  const posts = at(u+(a-u)*j/steps, v+(b-v)*j/steps);
                  if (!posts.some(p => p.z0 <= z && p.z1 >= z))
                    throw Error(id + ' has a disconnected rail or gatepost');
                }
              }
            }
            if (style===0) {
              joined(2.5,[2.25,12.25],[2.25,14.25],[5.75,14.25]);
              joined(2.5,[12.75,12.25],[12.75,14.25],[9.25,14.25]);
            }
            if (style===1) joined(14.5,[2.25,11.25],[2.25,12.25],[8.75,12.25],[8.75,11.25]);
            if (style===2) joined(15.5,[2.25,9.25],[2.25,11.75],[9.75,11.75],[9.75,9.25]);
          }
          const seen = new Set();
          for (const [style, design] of BBPlace.designs.entries()) {
            for (let turn = 0; turn < 4; turn++) {
              const id = design.name + ' view ' + turn;
              DARK = 0;
              lightsOn = false;
              const sprite = playerHouseSprite(turn, {style});
              checkApproach(id, style, turn, sprite);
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
    print('PASS: player home rotations, entrances, stairs and rails, pixel edges, paint channels and night lighting')


if __name__ == '__main__':
    main()
