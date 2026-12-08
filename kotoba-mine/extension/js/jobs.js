// Background jobs: anything that keeps running after you close its dialog (clips, dictionary
// downloads, breakdowns, English, audio exports) gets a small status card, bottom left.
// Cards can be folded into one "N running" pill. Finished jobs say so for a few seconds.
'use strict';

const Jobs = (() => {
  const jobs = new Map();
  let seq = 0, box = null, folded = localStorage.getItem('km-jobs-folded') === '1';
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  function ensureBox() {
    if (box) return box;
    box = h('div', ''); box.id = 'jobs';
    const pill = h('button', 'job-pill'); pill.type = 'button';
    pill.onclick = () => setFolded(!folded);
    box.append(pill, h('div', 'job-list'));
    document.body.appendChild(box);
    return box;
  }
  function setFolded(v) { folded = v; localStorage.setItem('km-jobs-folded', v ? '1' : '0'); render(); }
  function render() {
    ensureBox();
    const all = [...jobs.values()], live = all.filter(j => !j.finished);
    box.hidden = !all.length;
    box.classList.toggle('folded', folded);
    const pill = box.querySelector('.job-pill');
    pill.textContent = folded ? (live.length ? `⟳ ${live.length} running` : `✓ ${all.length} done`) : '–';
    pill.title = folded ? 'Show background jobs' : 'Fold background jobs';
    pill.classList.toggle('busy', folded && live.length > 0);
  }

  // start('Making clips', { stop: () => …, show: () => … }) → job; job.update(text, 0..1 or null), job.done(text, kind, actions)
  function start(title, opt = {}) {
    ensureBox();
    const id = ++seq;
    const el = h('div', 'job');
    const top = h('div', 'job-top');
    const t = h('b', 'job-title', title), acts = h('span', 'job-acts');
    top.append(t, acts);
    const msg = h('div', 'job-msg', opt.msg || 'Starting…');
    const bar = h('div', 'job-bar indet'), fill = h('i', '');
    bar.appendChild(fill);
    el.append(top, msg, bar);
    const btn = (label, fn, cls = '') => { const b = h('button', 'job-btn ' + cls, label); b.type = 'button'; b.onclick = e => { e.stopPropagation(); fn(b); }; acts.appendChild(b); return b; };
    const job = { id, title, el, finished: false, stopping: false,
      update(text, frac) {
        if (job.finished) return;
        if (text != null) msg.textContent = text;
        if (frac == null || !isFinite(frac)) bar.classList.add('indet');
        else { bar.classList.remove('indet'); fill.style.width = Math.round(Math.max(0, Math.min(1, frac)) * 100) + '%'; }
      },
      done(text, kind = 'ok', actions = []) {
        if (job.finished) return;
        job.finished = true;
        el.classList.add('fin', kind);
        msg.textContent = text || 'Done';
        bar.remove(); acts.textContent = '';
        for (const [label, fn] of actions) btn(label, () => { fn(); });
        btn('✕', () => remove(id), 'x').title = 'Dismiss';
        clearTimeout(job._t);
        job._t = setTimeout(() => remove(id), kind === 'ok' ? 7000 : 20000);
        render();
      },
      remove: () => remove(id)
    };
    if (opt.show) btn('Show', () => opt.show()).title = 'Open its window again';
    if (opt.stop) btn('Stop', b => { job.stopping = true; b.disabled = true; b.textContent = 'Stopping…'; opt.stop(); }, 'stop');
    jobs.set(id, job);
    box.querySelector('.job-list').appendChild(el);
    render();
    return job;
  }
  function remove(id) { const j = jobs.get(id); if (!j) return; clearTimeout(j._t); j.el.remove(); jobs.delete(id); render(); }
  const running = () => [...jobs.values()].filter(j => !j.finished);
  return { start, running, setFolded };
})();
