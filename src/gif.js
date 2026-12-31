/* ==========================================================================
   CATLOFT · GIF 导出
   把与预览相同的场景模型按固定时间点渲染成真实帧，再用 gifenc 编码。
   所有帧共享调色板，帧延迟 × 帧数 = 10 秒，所以 GIF 循环点与 SVG 一致。
   ========================================================================== */
'use strict';

const renderGif = (() => {
  const nextTick = () => new Promise((resolve) => window.setTimeout(resolve, 0));

  function throwIfAborted(signal) {
    if (signal && signal.aborted) throw new DOMException('已取消导出', 'AbortError');
  }

  async function drawFrame(canvas, ctx, state, width, height, time, signal) {
    throwIfAborted(signal);
    const markup = buildSceneSVG(state, {
      mode: 'frame',
      time,
      prefix: 'cl-frame',
      width,
      height,
    });
    const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    try {
      const image = new Image();
      image.decoding = 'async';
      const loaded = new Promise((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error('无法把这一帧画到画布上，可能是浏览器内存不足。'));
      });
      image.src = url;
      await loaded;
      throwIfAborted(signal);
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(image, 0, 0, width, height);
      return ctx.getImageData(0, 0, width, height).data;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /**
   * @param {object} stateInput 场景状态
   * @param {{width:number,height:number,frameCount:number,frameDelayMs:number,signal?:AbortSignal,onProgress?:(progress:object)=>void}} options
   * @returns {Promise<Uint8Array>}
   */
  return async function renderGif(stateInput, options) {
    const { width, height, frameCount, frameDelayMs, signal, onProgress } = options;
    const state = normalizeState(stateInput);
    const gifenc = window.GIFENC;
    if (!gifenc) throw new Error('GIF 编码器没有加载成功，请刷新页面。');
    if (frameCount < 2) throw new Error('GIF 至少需要两帧。');

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('当前浏览器无法创建画布，请换一个浏览器再试。');

    const sampleIndices = [0, Math.floor(frameCount * 0.25), Math.floor(frameCount * 0.5), Math.floor(frameCount * 0.75)];
    const total = sampleIndices.length + frameCount + 1;
    let done = 0;
    const report = (phase) => {
      if (onProgress) onProgress({ phase, done, total, progress: Math.min(1, done / total) });
    };

    // 1) Four spread-out frames are enough to cover every time-of-day colour in the scene.
    const samples = [];
    for (const sampleIndex of sampleIndices) {
      throwIfAborted(signal);
      const time = (sampleIndex / frameCount) * WORLD.cycle;
      samples.push(await drawFrame(canvas, ctx, state, width, height, time, signal));
      done += 1;
      report('palette');
      await nextTick();
    }

    let sampleBytes = 0;
    for (const sample of samples) sampleBytes += sample.length;
    const combined = new Uint8Array(sampleBytes);
    let offset = 0;
    for (const sample of samples) {
      combined.set(sample, offset);
      offset += sample.length;
    }
    const palette = gifenc.quantize(combined, 256, { format: 'rgb565' });
    samples.length = 0;

    // 2) Encode all frames with one shared palette so repeated flat colours stay stable.
    const encoder = gifenc.GIFEncoder();
    for (let frame = 0; frame < frameCount; frame += 1) {
      throwIfAborted(signal);
      const time = (frame / frameCount) * WORLD.cycle;
      const rgba = await drawFrame(canvas, ctx, state, width, height, time, signal);
      const indexed = gifenc.applyPalette(rgba, palette, 'rgb565');
      encoder.writeFrame(indexed, width, height, {
        palette: frame === 0 ? palette : undefined,
        delay: frameDelayMs,
        repeat: frame === 0 ? 0 : undefined,
      });
      done += 1;
      report('frames');
      if (frame % 2 === 0) await nextTick();
    }

    throwIfAborted(signal);
    encoder.finish();
    const bytes = encoder.bytes();
    done = total;
    report('packing');
    await nextTick();
    return bytes;
  };
})();
