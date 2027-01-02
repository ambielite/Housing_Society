const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const UPLOAD_DIRECTORY = path.join(process.cwd(), 'uploads', 'website-blog');

const saveWebsiteBlogAsset = (file) => {
  fs.mkdirSync(UPLOAD_DIRECTORY, { recursive: true });
  const extension = path.extname(file.originalname).toLowerCase();
  const filename = `${crypto.randomUUID()}${extension}`;
  fs.writeFileSync(path.join(UPLOAD_DIRECTORY, filename), file.buffer);
  return filename;
};

const getWebsiteBlogAssetPath = (filename) => path.join(UPLOAD_DIRECTORY, path.basename(filename));

module.exports = { saveWebsiteBlogAsset, getWebsiteBlogAssetPath };
