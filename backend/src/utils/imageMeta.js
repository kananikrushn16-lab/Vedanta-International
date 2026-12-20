import fs from 'node:fs';
import path from 'node:path';
import { imageSize } from 'image-size';

export function inspectMediaFile(filePath) {
  const stat = fs.statSync(filePath);
  const ext = path.extname(filePath).toLowerCase().replace('.', '');
  let width = null;
  let height = null;
  let format = ext.toUpperCase();

  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp', 'ico'].includes(ext)) {
    try {
      const buf = fs.readFileSync(filePath);
      const dims = imageSize(buf);
      if (dims && dims.width && dims.height) {
        width = dims.width;
        height = dims.height;
      }
      if (dims && dims.type) {
        format = dims.type.toUpperCase();
      }
    } catch {
      // Fallback for SVG without explicit width/height attributes: parse viewBox
      if (ext === 'svg') {
        try {
          const svgText = fs.readFileSync(filePath, 'utf8');
          const vb = svgText.match(/viewBox=["']\s*[\d.-]+\s+[\d.-]+\s+([\d.]+)\s+([\d.]+)\s*["']/i);
          if (vb) {
            width = Math.round(parseFloat(vb[1]));
            height = Math.round(parseFloat(vb[2]));
          }
        } catch {
          // ignore
        }
      }
    }
  }

  return {
    fileSize: stat.size,
    format,
    width,
    height,
    dimensionsLabel: width && height ? `${width} × ${height} px` : format === 'PDF' ? 'Document (PDF)' : 'Vector / Unknown',
  };
}
