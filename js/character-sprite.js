// Loads reference artwork (flat illustrations on a white background) and
// strips that white background to transparent at runtime, via a flood
// fill from the image edges (so white pixels *inside* the drawing, like
// an eye highlight, are left alone). No image-editing tool is needed;
// this just avoids shipping pre-edited assets.
window.CharacterSprite = (function () {
  function floodFillWhiteToTransparent(imageData) {
    const { data, width, height } = imageData;

    function isWhiteish(i) {
      return data[i] > 235 && data[i + 1] > 235 && data[i + 2] > 235;
    }

    const visited = new Uint8Array(width * height);
    const stack = [];
    function pushIfWhite(x, y) {
      if (x < 0 || y < 0 || x >= width || y >= height) return;
      const idx = y * width + x;
      if (visited[idx]) return;
      if (!isWhiteish(idx * 4)) return;
      visited[idx] = 1;
      stack.push(idx);
    }

    for (let x = 0; x < width; x++) {
      pushIfWhite(x, 0);
      pushIfWhite(x, height - 1);
    }
    for (let y = 0; y < height; y++) {
      pushIfWhite(0, y);
      pushIfWhite(width - 1, y);
    }

    while (stack.length) {
      const idx = stack.pop();
      const x = idx % width;
      const y = (idx / width) | 0;
      data[idx * 4 + 3] = 0;
      pushIfWhite(x + 1, y);
      pushIfWhite(x - 1, y);
      pushIfWhite(x, y + 1);
      pushIfWhite(x, y - 1);
    }
  }

  function removeWhiteBackground(img) {
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    floodFillWhiteToTransparent(imageData);
    ctx.putImageData(imageData, 0, 0);
    return canvas.toDataURL("image/png");
  }

  function loadProcessed(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          resolve(removeWhiteBackground(img));
        } catch (e) {
          resolve(src); // fallback: show the original (white box and all)
        }
      };
      img.onerror = () => resolve(src);
      img.src = src;
    });
  }

  return { loadProcessed };
})();
