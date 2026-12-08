const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.join(__dirname, '../../../uploads/home-care');
fs.mkdirSync(ROOT, { recursive: true });
const EXTENSIONS = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'video/mp4': '.mp4', 'video/quicktime': '.mov', 'video/webm': '.webm' };

const detectMime = (buffer, hintedMime) => {
  if (!Buffer.isBuffer(buffer)) return null;
  if (buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'image/png';
  if (buffer.toString('ascii',0,4)==='RIFF' && buffer.toString('ascii',8,12)==='WEBP') return 'image/webp';
  if (buffer.length >= 4 && buffer.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]))) return 'video/webm';
  if (buffer.toString('ascii',4,8)==='ftyp') return hintedMime === 'video/quicktime' ? 'video/quicktime' : 'video/mp4';
  return null;
};
const save = (buffer,mime) => {
  const key = `${crypto.randomUUID()}${EXTENSIONS[mime]}`;
  fs.writeFileSync(path.join(ROOT,key),buffer,{flag:'wx',mode:0o600});
  return key;
};
const fullPath = (key) => {
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp|mp4|mov|webm)$/i.test(String(key||''))) throw new Error('Invalid private media key');
  return path.join(ROOT,key);
};
module.exports = { ROOT, detectMime, save, fullPath };
