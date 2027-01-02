const express = require('express');
const multer = require('multer');
const path = require('path');
const bcrypt = require('bcryptjs');
const { query } = require('../../config/db');
const db = require('../../config/db');
const { authenticate } = require('../../common/authMiddleware');
const ApiError = require('../../common/ApiError');
const ApiResponse = require('../../common/ApiResponse');
const asyncHandler = require('../../common/asyncHandler');
const validate = require('../../common/validate');
const { generalLimiter } = require('../../common/rateLimiter');
const {
  createBlogSchema,
  updateBlogSchema,
  blogIdSchema,
  createEnquirySchema,
  updateEnquirySchema,
  enquiryIdSchema,
  createWebsiteResidentSchema,
  websiteResidentIdSchema,
  updateWebsiteResidentSchema,
} = require('./website-content.validation');
const { saveWebsiteBlogAsset, getWebsiteBlogAssetPath } = require('./website-content.storage');

const router = express.Router();
const allowedBlogAssets = new Map([
  ['application/pdf', new Set(['.pdf'])],
  ['image/jpeg', new Set(['.jpg', '.jpeg'])],
  ['image/png', new Set(['.png'])],
  ['image/webp', new Set(['.webp'])],
]);
const blogAssetUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    const extensions = allowedBlogAssets.get(file.mimetype);
    const extension = path.extname(file.originalname).toLowerCase();
    if (!extensions?.has(extension)) {
      return callback(new ApiError(400, 'Upload a PDF, JPG, JPEG, PNG, or WEBP file'));
    }
    callback(null, true);
  },
});
const residentPhotoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    const extensions = new Map([
      ['image/jpeg', new Set(['.jpg', '.jpeg'])],
      ['image/png', new Set(['.png'])],
      ['image/webp', new Set(['.webp'])],
    ]);
    const allowedExtensions = extensions.get(file.mimetype);
    const extension = path.extname(file.originalname).toLowerCase();
    if (!allowedExtensions?.has(extension)) {
      return callback(new ApiError(400, 'Profile photo must be a JPG, PNG, or WEBP image.'));
    }
    callback(null, true);
  },
});
const parseResidentPhoto = (req, res, next) => residentPhotoUpload.single('profilePhoto')(req, res, (error) => {
  if (error instanceof multer.MulterError) return next(new ApiError(400, error.message));
  next(error);
});
const requireSuperAdmin = (req, res, next) => {
  if (!req.user?.roles?.includes('SUPER_ADMIN')) {
    return next(new ApiError(403, 'Super Admin access is required'));
  }
  return next();
};

const blogColumns = `id, title, slug, seo_title AS "seoTitle", meta_description AS "metaDescription",
  social_title AS "socialTitle", social_description AS "socialDescription",
  category, image_url AS "imageUrl", author, content,
  status, published_at AS "publishedAt", created_at AS "createdAt", updated_at AS "updatedAt"`;
const enquiryColumns = `id, name, phone, society, city, reason, message, status, notes,
  received_at AS "receivedAt", updated_at AS "updatedAt"`;

// Public blog listing only returns articles that an administrator has published.
router.get('/blogs', asyncHandler(async (_req, res) => {
  const result = await query(
    `SELECT ${blogColumns} FROM website_blog_posts
      WHERE status = 'published'
      ORDER BY published_at DESC NULLS LAST, updated_at DESC`
  );
  return ApiResponse.success(res, result.rows, 'Published articles loaded');
}));

// The demo form is public; persist it centrally and always start it as New.
router.post('/enquiries', generalLimiter, validate(createEnquirySchema), asyncHandler(async (req, res) => {
  const { name, phone, society, city, reason, message } = req.body;
  const result = await query(
    `INSERT INTO website_demo_enquiries (name, phone, society, city, reason, message)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING ${enquiryColumns}`,
    [name, phone, society, city, reason, message]
  );
  return ApiResponse.success(res, result.rows[0], 'Demo enquiry submitted', 201);
}));

router.get('/assets/:filename', (req, res, next) => {
  if (!/^[0-9a-f-]+\.(?:pdf|jpg|jpeg|png|webp)$/i.test(req.params.filename)) {
    return next(new ApiError(404, 'Blog asset not found'));
  }
  return res.sendFile(getWebsiteBlogAssetPath(req.params.filename), (error) => {
    if (error) next(error);
  });
});

router.use('/admin', authenticate, requireSuperAdmin);

router.post('/admin/assets', (req, res, next) => {
  blogAssetUpload.single('file')(req, res, (error) => {
    if (error instanceof multer.MulterError) return next(new ApiError(400, error.message));
    next(error);
  });
}, asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, 'Choose a file to upload');
  const filename = saveWebsiteBlogAsset(req.file);
  return ApiResponse.success(res, {
    url: `/api/v1/website-content/assets/${filename}`,
    fileName: req.file.originalname,
    mimeType: req.file.mimetype,
  }, 'Blog asset uploaded', 201);
}));

router.get('/admin/blogs', asyncHandler(async (_req, res) => {
  const result = await query(
    `SELECT ${blogColumns} FROM website_blog_posts ORDER BY updated_at DESC`
  );
  return ApiResponse.success(res, result.rows, 'Blog posts loaded');
}));

const websiteResidentColumns = `wr.id, u.id AS "userId", u.first_name AS "firstName",
  wr.middle_name AS "middleName", u.last_name AS "lastName", u.email,
  u.phone AS mobile, wr.date_of_birth AS "dateOfBirth", wr.address,
  (wr.profile_photo_data IS NOT NULL) AS "hasProfilePhoto", u.status,
  wr.created_at AS "createdAt"`;

router.get('/admin/residents', asyncHandler(async (_req, res) => {
  const result = await query(
    `SELECT ${websiteResidentColumns}
       FROM website_residents wr
       JOIN users u ON u.id = wr.user_id
      WHERE u.status = 'ACTIVE'
      ORDER BY wr.created_at DESC, u.first_name, u.last_name`
  );
  return ApiResponse.success(res, result.rows, 'Website residents loaded');
}));

router.post('/admin/residents', parseResidentPhoto, validate(createWebsiteResidentSchema), asyncHandler(async (req, res) => {
  const { firstName, middleName, lastName, dateOfBirth, address, email, mobile, temporaryPassword } = req.body;
  const normalizedEmail = email.trim().toLowerCase();
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    const existing = await client.query('SELECT id FROM users WHERE lower(email) = lower($1) LIMIT 1', [normalizedEmail]);
    if (existing.rowCount) throw new ApiError(409, 'An account with this email address already exists.');

    const role = await client.query(
      `SELECT id FROM roles WHERE code = 'WEBSITE_RESIDENT' AND society_id IS NULL AND status = 'ACTIVE' LIMIT 1`
    );
    if (!role.rowCount) throw new ApiError(500, 'Website resident role is not configured. Apply the website residents database migration.');

    const passwordHash = await bcrypt.hash(temporaryPassword, 12);
    const account = await client.query(
      `INSERT INTO users (society_id, email, phone, password_hash, first_name, last_name, status)
       VALUES (NULL, $1, $2, $3, $4, $5, 'ACTIVE')
       RETURNING id`,
      [normalizedEmail, mobile, passwordHash, firstName.trim(), lastName.trim()]
    );
    const userId = account.rows[0].id;
    await client.query(
      `INSERT INTO user_roles (user_id, role_id, society_id, assigned_by)
       VALUES ($1, $2, NULL, $3)`,
      [userId, role.rows[0].id, req.user.id]
    );
    const resident = await client.query(
      `INSERT INTO website_residents
         (user_id, middle_name, date_of_birth, address, profile_photo_data, profile_photo_mime_type, created_by)
       VALUES ($1, NULLIF($2, ''), NULLIF($3, '')::date, NULLIF($4, ''), $5, $6, $7)
       RETURNING id, created_at AS "createdAt", (profile_photo_data IS NOT NULL) AS "hasProfilePhoto"`,
      [userId, middleName || '', dateOfBirth || '', address || '', req.file?.buffer || null, req.file?.mimetype || null, req.user.id]
    );
    await client.query('COMMIT');

    return ApiResponse.success(res, {
      ...resident.rows[0], userId, firstName: firstName.trim(), middleName: middleName?.trim() || '',
      lastName: lastName.trim(), email: normalizedEmail, mobile, dateOfBirth: dateOfBirth || null,
      address: address?.trim() || '', status: 'ACTIVE',
    }, 'Website resident created', 201);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    if (error.code === '23505') throw new ApiError(409, 'An account with this email address already exists.');
    throw error;
  } finally {
    client.release();
  }
}));

router.get('/admin/residents/:id/photo', validate(websiteResidentIdSchema, 'params'), asyncHandler(async (req, res) => {
  const result = await query(
    'SELECT profile_photo_data, profile_photo_mime_type FROM website_residents WHERE id = $1 AND profile_photo_data IS NOT NULL',
    [req.params.id]
  );
  if (!result.rowCount) throw new ApiError(404, 'Resident profile photo not found');
  res.setHeader('Content-Type', result.rows[0].profile_photo_mime_type);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.send(result.rows[0].profile_photo_data);
}));

router.patch('/admin/residents/:id', parseResidentPhoto, validate(websiteResidentIdSchema, 'params'), validate(updateWebsiteResidentSchema), asyncHandler(async (req, res) => {
  const { firstName, middleName, lastName, dateOfBirth, address, email, mobile, temporaryPassword } = req.body;
  const normalizedEmail = email.trim().toLowerCase();
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    const current = await client.query(
      `SELECT wr.id, wr.user_id
         FROM website_residents wr
         JOIN users u ON u.id = wr.user_id
        WHERE wr.id = $1 AND u.status = 'ACTIVE'
        FOR UPDATE OF wr, u`,
      [req.params.id]
    );
    if (!current.rowCount) throw new ApiError(404, 'Resident record not found.');
    const userId = current.rows[0].user_id;
    const duplicate = await client.query(
      'SELECT id FROM users WHERE lower(email) = lower($1) AND id <> $2 LIMIT 1',
      [normalizedEmail, userId]
    );
    if (duplicate.rowCount) throw new ApiError(409, 'An account with this email address already exists.');

    if (temporaryPassword) {
      const passwordHash = await bcrypt.hash(temporaryPassword, 12);
      await client.query(
        `UPDATE users SET email = $2, phone = $3, first_name = $4, last_name = $5,
                          password_hash = $6, updated_at = now()
          WHERE id = $1`,
        [userId, normalizedEmail, mobile, firstName.trim(), lastName.trim(), passwordHash]
      );
    } else {
      await client.query(
        `UPDATE users SET email = $2, phone = $3, first_name = $4, last_name = $5, updated_at = now()
          WHERE id = $1`,
        [userId, normalizedEmail, mobile, firstName.trim(), lastName.trim()]
      );
    }
    const removePhoto = req.body.removeProfilePhoto === true || req.body.removeProfilePhoto === 'true';
    await client.query(
      `UPDATE website_residents
          SET middle_name = NULLIF($2, ''), date_of_birth = NULLIF($3, '')::date,
              address = NULLIF($4, ''),
              profile_photo_data = CASE WHEN $5 THEN NULL WHEN $6::bytea IS NOT NULL THEN $6::bytea ELSE profile_photo_data END,
              profile_photo_mime_type = CASE WHEN $5 THEN NULL WHEN $7::text IS NOT NULL THEN $7::text ELSE profile_photo_mime_type END,
              updated_at = now()
        WHERE id = $1`,
      [req.params.id, middleName || '', dateOfBirth || '', address || '', removePhoto, req.file?.buffer || null, req.file?.mimetype || null]
    );
    await client.query('COMMIT');
    const result = await query(
      `SELECT ${websiteResidentColumns} FROM website_residents wr JOIN users u ON u.id = wr.user_id WHERE wr.id = $1`,
      [req.params.id]
    );
    return ApiResponse.success(res, result.rows[0], 'Website resident updated');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    if (error.code === '23505') throw new ApiError(409, 'An account with this email address already exists.');
    throw error;
  } finally {
    client.release();
  }
}));

router.delete('/admin/residents/:id', validate(websiteResidentIdSchema, 'params'), asyncHandler(async (req, res) => {
  const result = await query(
    `UPDATE users u SET status = 'INACTIVE', updated_at = now()
       FROM website_residents wr
      WHERE wr.id = $1 AND u.id = wr.user_id AND u.status = 'ACTIVE'
      RETURNING wr.id`,
    [req.params.id]
  );
  if (!result.rowCount) throw new ApiError(404, 'Resident record not found.');
  return ApiResponse.success(res, { id: result.rows[0].id }, 'Resident account deactivated');
}));

async function ensureUniqueBlogSlug(slug, excludeId = null) {
  const result = await query(
    `SELECT id FROM website_blog_posts WHERE slug = $1 AND ($2::uuid IS NULL OR id <> $2) LIMIT 1`,
    [slug, excludeId]
  );
  if (result.rowCount) throw new ApiError(409, 'This blog URL is already in use. Choose a different slug.');
}

router.post('/admin/blogs', validate(createBlogSchema), asyncHandler(async (req, res) => {
  const { title, slug, seoTitle, metaDescription, socialTitle, socialDescription, category, imageUrl, author, content, status } = req.body;
  await ensureUniqueBlogSlug(slug);
  const result = await query(
    `INSERT INTO website_blog_posts
      (title, slug, seo_title, meta_description, social_title, social_description, category, image_url, author, content, status, published_at, created_by, updated_by)
     VALUES ($1::varchar(180), $2, COALESCE(NULLIF($3, ''), $1::varchar(180)),
       COALESCE(NULLIF($4, ''), LEFT(regexp_replace($10, '\\s+', ' ', 'g'), 160)),
       $5, $6, $7, $8, COALESCE(NULLIF($9, ''), 'ShubhaNivas Team'), $10, $11::varchar,
       CASE WHEN $11::varchar = 'published' THEN now() ELSE NULL END, $12, $12)
     RETURNING ${blogColumns}`,
    [title, slug, seoTitle || '', metaDescription || '', socialTitle || '', socialDescription || '', category, imageUrl || null, author || '', content, status, req.user.id]
  );
  return ApiResponse.success(res, result.rows[0], 'Blog post created', 201);
}));

router.put('/admin/blogs/:id', validate(blogIdSchema, 'params'), validate(updateBlogSchema), asyncHandler(async (req, res) => {
  const { title, slug, seoTitle, metaDescription, socialTitle, socialDescription, category, imageUrl, author, content, status } = req.body;
  await ensureUniqueBlogSlug(slug, req.params.id);
  const result = await query(
    `UPDATE website_blog_posts SET
       title = $2::varchar(180), slug = $3, seo_title = COALESCE(NULLIF($4, ''), $2::varchar(180)),
       meta_description = COALESCE(NULLIF($5, ''), LEFT(regexp_replace($10, '\\s+', ' ', 'g'), 160)),
       social_title = $6, social_description = $7, category = $8, image_url = $9,
       author = COALESCE(NULLIF($11, ''), 'ShubhaNivas Team'), content = $10, status = $12::varchar,
       published_at = CASE
         WHEN $12::varchar = 'draft' THEN NULL
         WHEN status = 'draft' OR published_at IS NULL THEN now()
         ELSE published_at
       END,
       updated_by = $13, updated_at = now()
     WHERE id = $1
     RETURNING ${blogColumns}`,
    [req.params.id, title, slug, seoTitle || '', metaDescription || '', socialTitle || '', socialDescription || '', category, imageUrl || null, content, author || '', status, req.user.id]
  );
  if (!result.rowCount) throw new ApiError(404, 'Blog post not found');
  return ApiResponse.success(res, result.rows[0], 'Blog post updated');
}));

router.delete('/admin/blogs/:id', validate(blogIdSchema, 'params'), asyncHandler(async (req, res) => {
  const result = await query('DELETE FROM website_blog_posts WHERE id = $1 RETURNING id', [req.params.id]);
  if (!result.rowCount) throw new ApiError(404, 'Blog post not found');
  return ApiResponse.success(res, { id: result.rows[0].id }, 'Blog post deleted');
}));

router.get('/admin/enquiries', asyncHandler(async (_req, res) => {
  const result = await query(
    `SELECT ${enquiryColumns} FROM website_demo_enquiries ORDER BY received_at DESC`
  );
  return ApiResponse.success(res, result.rows, 'Demo enquiries loaded');
}));

router.patch('/admin/enquiries/:id', validate(enquiryIdSchema, 'params'), validate(updateEnquirySchema), asyncHandler(async (req, res) => {
  const result = await query(
    `UPDATE website_demo_enquiries
        SET status = $2, notes = $3, updated_at = now()
      WHERE id = $1
      RETURNING ${enquiryColumns}`,
    [req.params.id, req.body.status, req.body.notes]
  );
  if (!result.rowCount) throw new ApiError(404, 'Demo enquiry not found');
  return ApiResponse.success(res, result.rows[0], 'Demo enquiry updated');
}));

router.delete('/admin/enquiries/:id', validate(enquiryIdSchema, 'params'), asyncHandler(async (req, res) => {
  const result = await query('DELETE FROM website_demo_enquiries WHERE id = $1 RETURNING id', [req.params.id]);
  if (!result.rowCount) throw new ApiError(404, 'Demo enquiry not found');
  return ApiResponse.success(res, { id: result.rows[0].id }, 'Demo enquiry deleted');
}));

module.exports = router;
