const { chromium } = require('../pw');
(async () => {
  const b = await chromium.launch({ executablePath: require('../pw').executablePath });
  const p = await b.newPage();
  await p.setContent('<input type=file id=f><video id=v></video>');
  for (const f of ['test_vp9.mkv', 'test_subs.mkv', 'test_hevc.mkv']) {
    await p.setInputFiles('#f', __dirname + '/../' + f);
    const r = await p.evaluate(() => new Promise(res => { const v = document.getElementById('v'); v.onloadeddata = () => res('ok ' + v.videoWidth + 'x' + v.videoHeight + ' audio=' + (v.audioTracks ? v.audioTracks.length : '?') + ' webkitAudio=' + v.webkitAudioDecodedByteCount); v.onerror = () => res('error ' + (v.error && v.error.code + ' ' + v.error.message)); setTimeout(() => res('timeout'), 5000); v.src = URL.createObjectURL(document.getElementById('f').files[0]); }));
    console.log(f, r, await p.evaluate(() => document.createElement('video').canPlayType('video/x-matroska')));
  }
  await b.close();
})();
