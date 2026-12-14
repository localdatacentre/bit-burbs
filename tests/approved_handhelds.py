"""Compare the real patrol frames with the approved R1 and T1 artwork."""
from pathlib import Path
from shutil import which

from playwright.sync_api import sync_playwright


def main():
    root = Path(__file__).resolve().parents[1]
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('google-chrome') or which('chromium'))
        page = browser.new_page()
        page.add_script_tag(path=str(root / 'my-place.js'))
        page.add_script_tag(path=str(root / 'docs/my-place/device-study/equipment.js'))
        page.evaluate("""() => {
          const frame = (pose, stage, reading) =>
            BBPlace.streetFrame('officer', pose, 3, false, stage, reading);
          const pixels = (canvas, x, y, w, h) =>
            canvas.getContext('2d').getImageData(x, y, w, h).data;
          for (const [kind, stage] of [['radar','aim'], ['tablet','tablet']]) {
            const actual = frame('right', stage);
            const study = BBDeviceStudy.held(kind, 0, 'right');
            // The centred game sprite adds 24 pixels before the study's origin.
            if (actual.width !== 96 || actual.height !== 72) throw Error(stage+' frame size');
            const got = pixels(actual, 24, 0, 72, 72);
            const expected = pixels(study, 0, 0, 72, 72);
            const i = got.findIndex((v, k) => v !== expected[k]);
            if (i >= 0) throw Error(stage+' differs at '+Math.floor(i/4)%72+','+Math.floor(i/288));
          }

          // Only the casing mirrors. Read the 7 x 5 LCD from left to right in both profiles.
          const digits = ['1110101', '1000101', '1110111', '0010001', '1110001'].join('');
          for (const pose of ['right', 'left']) {
            const meter = frame(pose, 'caught', {speed:54, over:true});
            const x = pose === 'right' ? 72 : meter.width-72-7;
            const lcd = pixels(meter, x, 33, 7, 5);
            for (let i = 0; i < digits.length; i++) {
              const color = digits[i] === '1' ? [255,177,104,255] : [22,29,43,255];
              if (color.some((v, c) => v !== lcd[4*i+c])) throw Error(pose+' LCD pixel '+i);
            }
          }
        }""")
        browser.close()
    print('PASS: R1 and T1 match the sprite studies and both profiles show 54 km/h')


if __name__ == '__main__':
    main()
