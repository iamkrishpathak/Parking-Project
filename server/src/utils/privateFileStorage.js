const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');

const privateRoot = path.resolve(
  process.env.PRIVATE_UPLOADS_DIR || path.join(__dirname, '../../private-uploads')
);
const storageBackend = String(
  process.env.PRIVATE_FILE_STORAGE || (process.env.PRIVATE_UPLOADS_DIR ? 'local' : 'mongo')
).toLowerCase();
const bucketName = process.env.PRIVATE_FILES_BUCKET || 'parkbandhu_private_uploads';

if (!['mongo', 'local'].includes(storageBackend)) {
  throw new Error('PRIVATE_FILE_STORAGE must be either "mongo" or "local"');
}

const allowedTypes = {
  image: {
    jpg: { mime: 'image/jpeg', signature: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
    png: { mime: 'image/png', signature: (b) => b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) },
    gif: { mime: 'image/gif', signature: (b) => b.toString('ascii', 0, 6) === 'GIF87a' || b.toString('ascii', 0, 6) === 'GIF89a' },
    webp: { mime: 'image/webp', signature: (b) => b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' },
  },
  document: {
    jpg: { mime: 'image/jpeg', signature: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
    png: { mime: 'image/png', signature: (b) => b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) },
    gif: { mime: 'image/gif', signature: (b) => b.toString('ascii', 0, 6) === 'GIF87a' || b.toString('ascii', 0, 6) === 'GIF89a' },
    pdf: { mime: 'application/pdf', signature: (b) => b.toString('ascii', 0, 5) === '%PDF-' },
  },
};

let cachedBucket;
let cachedDatabase;
const getBucket = () => {
  const database = mongoose.connection.db;
  if (!database) throw new Error('MongoDB must be connected before storing private files');
  if (!cachedBucket || cachedDatabase !== database) {
    cachedDatabase = database;
    cachedBucket = new mongoose.mongo.GridFSBucket(database, { bucketName });
  }
  return cachedBucket;
};

const isValidPrivateKey = (category, privateKey) => (
  ['image', 'document'].includes(category)
  && typeof privateKey === 'string'
  && privateKey.length <= 100
  && path.basename(privateKey) === privateKey
  && !privateKey.includes('..')
);

const identifyFile = (buffer, category) => {
  const candidates = allowedTypes[category] || {};
  for (const [extension, type] of Object.entries(candidates)) {
    if (type.signature(buffer)) return { extension, mimeType: type.mime };
  }
  return null;
};

const storeInMongo = (buffer, category, privateKey, fileType, originalName) => new Promise((resolve, reject) => {
  const upload = getBucket().openUploadStream(privateKey, {
    contentType: fileType.mimeType,
    metadata: { category, originalName },
  });
  upload.once('error', reject);
  upload.once('finish', () => resolve());
  upload.end(buffer);
});

const storePrivateFile = async (buffer, category, originalName) => {
  const fileType = identifyFile(buffer, category);
  if (!fileType) throw new Error(`Unsupported or invalid ${category} file content`);

  const privateKey = `${crypto.randomUUID()}.${fileType.extension}`;
  const safeOriginalName = path.basename(String(originalName || 'upload').replace(/\\/g, '/')).slice(0, 255);

  if (storageBackend === 'mongo') {
    await storeInMongo(buffer, category, privateKey, fileType, safeOriginalName);
  } else {
    const directory = path.join(privateRoot, category);
    await fsp.mkdir(directory, { recursive: true, mode: 0o700 });
    await fsp.writeFile(path.join(directory, privateKey), buffer, { flag: 'wx', mode: 0o600 });
  }

  return {
    privateKey,
    mimeType: fileType.mimeType,
    originalName: safeOriginalName,
    size: buffer.length,
  };
};

const getLocalPrivateFilePath = (category, privateKey) => {
  if (!isValidPrivateKey(category, privateKey)) return null;
  return path.join(privateRoot, category, privateKey);
};

const getPrivateFileStream = async (category, privateKey) => {
  if (!isValidPrivateKey(category, privateKey)) return null;

  if (storageBackend === 'mongo') {
    const bucket = getBucket();
    const [file] = await bucket.find({ filename: privateKey, 'metadata.category': category }).sort({ uploadDate: -1 }).limit(1).toArray();
    if (file) return bucket.openDownloadStream(file._id);
  }

  // Read existing local uploads during migration; new production uploads go to MongoDB GridFS.
  const localPath = getLocalPrivateFilePath(category, privateKey);
  try {
    await fsp.access(localPath);
    return fs.createReadStream(localPath);
  } catch (_error) {
    return null;
  }
};

const deletePrivateFile = async (category, privateKey) => {
  if (!isValidPrivateKey(category, privateKey)) return;

  if (storageBackend === 'mongo') {
    const bucket = getBucket();
    const files = await bucket.find({ filename: privateKey, 'metadata.category': category }).toArray();
    await Promise.all(files.map((file) => bucket.delete(file._id)));
  }

  // Remove a legacy local copy too, if one exists.
  const localPath = getLocalPrivateFilePath(category, privateKey);
  await fsp.unlink(localPath).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
  });
};

module.exports = {
  identifyFile,
  storePrivateFile,
  getPrivateFileStream,
  deletePrivateFile,
  getPrivateFilePath: getLocalPrivateFilePath,
  privateRoot,
  storageBackend,
  bucketName,
};
