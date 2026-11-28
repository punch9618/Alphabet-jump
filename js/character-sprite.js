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

  // Trims fully-transparent margins, returning a new tightly-cropped
  // canvas around whatever is left.
  function cropToOpaqueBounds(canvas) {
    const ctx = canvas.getContext("2d");
    const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let minX = width,
      minY = height,
      maxX = -1,
      maxY = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3] > 0) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) return canvas; // fully transparent, nothing to crop
    const cropW = maxX - minX + 1;
    const cropH = maxY - minY + 1;
    const out = document.createElement("canvas");
    out.width = cropW;
    out.height = cropH;
    out.getContext("2d").drawImage(canvas, minX, minY, cropW, cropH, 0, 0, cropW, cropH);
    return out;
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

  // Rotates the artwork by `angleDeg` (clockwise), removes its white
  // background, and trims the result tight around the shape — used to
  // turn a diagonally-posed image (e.g. a candy drawn on the "/" angle)
  // into a clean horizontal strip, without a separately-edited asset.
  function loadProcessedRotated(src, angleDeg) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const angle = (angleDeg * Math.PI) / 180;
          const w = img.naturalWidth;
          const h = img.naturalHeight;
          const diag = Math.ceil(Math.sqrt(w * w + h * h));

          const canvas = document.createElement("canvas");
          canvas.width = diag;
          canvas.height = diag;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, diag, diag);
          ctx.translate(diag / 2, diag / 2);
          ctx.rotate(angle);
          ctx.drawImage(img, -w / 2, -h / 2, w, h);

          const imageData = ctx.getImageData(0, 0, diag, diag);
          floodFillWhiteToTransparent(imageData);
          ctx.putImageData(imageData, 0, 0);

          const cropped = cropToOpaqueBounds(canvas);
          resolve(cropped.toDataURL("image/png"));
        } catch (e) {
          resolve(src);
        }
      };
      img.onerror = () => resolve(src);
      img.src = src;
    });
  }

  return { loadProcessed, loadProcessedRotated };
})();
