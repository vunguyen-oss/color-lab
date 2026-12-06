#!/usr/bin/env node
/* Headless Edge inspection helper.
 * Usage:
 *   node tools/cdp.js inspect <url> [width] [height]
 *   node tools/cdp.js shot <url> <width> <height> <out.png> [clickSelector]
 *   node tools/cdp.js eval <url> "<expression>" [width] [height]
 */
'use strict';

const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9300 + Math.floor(Math.random() * 500);
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'colorlab-cdp-'));

const cmd = process.argv[2];
const url = process.argv[3];

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function getTarget() {
  for (let i = 0; i < 80; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await res.json();
      const page = list.find(t => t.type === 'page');
      if (page && page.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch (e) { /* not up yet */ }
    await sleep(250);
  }
  throw new Error('CDP target did not appear');
}

class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 0;
    this.pending = new Map();
    this.events = [];
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(JSON.stringify(msg.error)));
        else p.resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
  }
  ready() {
    return new Promise((resolve, reject) => {
      if (this.ws.readyState === 1) return resolve();
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
  }
  send(method, params) {
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params: params || {} }));
    });
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true
    });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
    return r.result.value;
  }
}

(async () => {
  if (!cmd || !url) {
    console.log('usage: inspect <url> [w] [h] | shot <url> <w> <h> <out> [click] | eval <url> <expr>');
    process.exit(1);
  }

  let width = 430;
  let height = 1200;
  let out = null;
  let clickSel = null;
  let expression = null;

  if (cmd === 'inspect') {
    width = +(process.argv[4] || 430);
    height = +(process.argv[5] || 1200);
  } else if (cmd === 'shot') {
    width = +(process.argv[4] || 1440);
    height = +(process.argv[5] || 1200);
    out = process.argv[6];
    clickSel = process.argv[7] || null;
  } else if (cmd === 'eval') {
    expression = process.argv[4];
    width = +(process.argv[5] || 1440);
    height = +(process.argv[6] || 1200);
  } else if (cmd === 'persist') {
    width = +(process.argv[4] || 1440);
    height = +(process.argv[5] || 1000);
  } else if (cmd === 'check') {
    width = +(process.argv[4] || 1440);
    height = +(process.argv[5] || 1000);
  } else if (cmd === 'quizpersist') {
    width = +(process.argv[4] || 1440);
    height = +(process.argv[5] || 1000);
  }

  // CL_WEBGL=1 enables SwiftShader so WebGL pages (the 3D diorama) render headlessly.
  const gpuFlags = process.env.CL_WEBGL
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
    : ['--disable-gpu'];

  const edge = spawn(EDGE, [
    '--headless=new',
    ...gpuFlags,
    '--no-first-run',
    '--allow-file-access-from-files',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${PROFILE}`,
    `--window-size=${width},${height}`,
    'about:blank'
  ], { stdio: 'ignore' });

  let cdp;
  try {
    const wsUrl = await getTarget();
    cdp = new CDP(wsUrl);
    await cdp.ready();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width, height, deviceScaleFactor: 1, mobile: width < 700
    });
    await cdp.send('Page.navigate', { url });
    await sleep(process.env.CL_WEBGL ? 5200 : 2800);

    if (cmd === 'inspect') {
      const result = await cdp.eval(`(() => {
        const vw = document.documentElement.clientWidth;
        const bad = [];
        document.querySelectorAll('*').forEach(el => {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.right > vw + 1) {
            bad.push({
              tag: el.tagName,
              id: el.id,
              cls: String(el.className || '').slice(0, 90),
              left: Math.round(r.left),
              right: Math.round(r.right),
              width: Math.round(r.width)
            });
          }
        });
        return {
          viewport: vw,
          bodyScrollWidth: document.body.scrollWidth,
          docScrollWidth: document.documentElement.scrollWidth,
          count: bad.length,
          bad: bad.slice(0, 40)
        };
      })()`);
      console.log(JSON.stringify(result, null, 2));
    } else if (cmd === 'shot') {
      if (clickSel) {
        for (const sel of clickSel.split('|')) {
          const clicked = await cdp.eval(`(() => {
            const el = document.querySelector(${JSON.stringify(sel)});
            if (!el) return 'not found';
            el.click();
            return 'clicked';
          })()`);
          console.log('click:', sel, clicked);
          await sleep(process.env.CL_WEBGL ? 4200 : 700);
        }
      }
      if (process.env.CL_SHOT_SCROLL) {
        const scrolled = await cdp.eval(`(() => {
          const el = document.querySelector(${JSON.stringify(process.env.CL_SHOT_SCROLL)});
          if (!el) return 'not found';
          el.scrollIntoView({ block: 'start' });
          return 'scrolled';
        })()`);
        console.log('scroll:', process.env.CL_SHOT_SCROLL, scrolled);
        await sleep(600);
      }
      const clip = process.env.CL_SHOT_CLIP
        ? process.env.CL_SHOT_CLIP.split(',').map(Number)
        : null;
      const shotParams = { format: 'png' };
      if (clip) {
        shotParams.clip = { x: clip[0], y: clip[1], width: clip[2], height: clip[3], scale: 1 };
      }
      const shot = await cdp.send('Page.captureScreenshot', shotParams);
      fs.writeFileSync(out, Buffer.from(shot.data, 'base64'));
      console.log('wrote', out);
    } else if (cmd === 'eval') {
      const result = await cdp.eval(expression);
      console.log(typeof result === 'string' ? result : JSON.stringify(result, null, 2));
    } else if (cmd === 'check') {
      await cdp.send('Log.enable');
      const routes = [];
      for (const hash of ['#/pipeline', '#/light', '#/vision', '#/transfer', '#/spaces', '#/two-axes', '#/ocio', '#/tonemap', '#/odt', '#/grade', '#/sensor', '#/compress', '#/lut', '#/selftest', '#/recap', '#/pipeline']) {
        await cdp.eval(`location.hash = ${JSON.stringify(hash)}`);
        await sleep(1000);
        routes.push(await cdp.eval(`(() => {
          const h1 = document.querySelector('.module h1');
          return { hash: location.hash, title: h1 ? h1.textContent : null };
        })()`));
      }
      const errors = cdp.events.filter(e =>
        e.method === 'Runtime.exceptionThrown' ||
        (e.method === 'Log.entryAdded' && e.params.entry.level === 'error') ||
        (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error')
      ).map(e => ({ method: e.method, params: e.params }));
      console.log(JSON.stringify({ routes, errors }, null, 2));
    } else if (cmd === 'quizpersist') {
      const before = await cdp.eval(`(async () => {
        document.querySelector('#recap-start').click();
        await new Promise(r => setTimeout(r, 80));
        for (let i = 0; i < 40; i++) {
          const choices = document.querySelectorAll('.quiz-choice');
          if (!choices.length) break;
          choices[0].click();
          await new Promise(r => setTimeout(r, 10));
          const next = document.querySelector('#quiz-next');
          if (next) next.click();
          await new Promise(r => setTimeout(r, 10));
        }
        await new Promise(r => setTimeout(r, 200));
        return {
          score: document.querySelector('.result-score') ? document.querySelector('.result-score').textContent : '?',
          stored: localStorage.getItem('colorlab.quiz.v1')
        };
      })()`);
      await cdp.send('Page.reload', { ignoreCache: true });
      await sleep(2200);
      const after = await cdp.eval(`(() => ({
        dash: document.querySelector('.dash-cards') ? document.querySelector('.dash-cards').textContent.replace(/\\s+/g, ' ').trim() : null,
        best: document.querySelector('.quiz-best') ? document.querySelector('.quiz-best').textContent.trim() : null
      }))()`);
      console.log(JSON.stringify({ before, after }, null, 2));
    } else if (cmd === 'persist') {
      const before = await cdp.eval(`(() => {
        const b = document.querySelector('[data-complete="pipeline"]');
        b.click();
        return {
          stored: localStorage.getItem('colorlab.progress.v1'),
          pill: document.querySelector('#progress-pill').textContent.trim(),
          text: b.textContent
        };
      })()`);
      await cdp.send('Page.reload', { ignoreCache: true });
      await sleep(2200);
      const after = await cdp.eval(`(() => ({
        pill: document.querySelector('#progress-pill').textContent.trim(),
        navStatus: document.querySelector('.nav-item[data-route="pipeline"] .nav-status').textContent,
        text: document.querySelector('[data-complete="pipeline"]').textContent,
        stored: localStorage.getItem('colorlab.progress.v1')
      }))()`);
      console.log(JSON.stringify({ before, after }, null, 2));
    }
  } finally {
    try { edge.kill(); } catch (e) { /* noop */ }
    setTimeout(() => process.exit(0), 200);
  }
})().catch(err => {
  console.error(err.stack || err);
  process.exit(1);
});
