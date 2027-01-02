const Joi = require('joi');

const blogFields = {
  title: Joi.string().trim().min(5).max(180).required(),
  slug: Joi.string().trim().lowercase().pattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(220).required(),
  seoTitle: Joi.string().trim().max(70).allow('', null).default(''),
  metaDescription: Joi.string().trim().max(160).allow('', null).default(''),
  socialTitle: Joi.string().trim().max(100).allow('', null).default(''),
  socialDescription: Joi.string().trim().max(200).allow('', null).default(''),
  category: Joi.string().trim().min(1).max(80).required(),
  imageUrl: Joi.alternatives().try(
    Joi.string().uri({ scheme: ['http', 'https'] }),
    Joi.string().pattern(/^\/api\/v1\/website-content\/assets\/[0-9a-f-]+\.(?:pdf|jpg|jpeg|png|webp)$/i)
  ).allow('', null).default(null),
  author: Joi.string().trim().max(120).allow('', null).default('ShubhaNivas Team'),
  content: Joi.string().trim().min(20).max(300000).required(),
  status: Joi.string().valid('draft', 'published').required(),
};

const createBlogSchema = Joi.object(blogFields);
const updateBlogSchema = Joi.object(blogFields);
const blogIdSchema = Joi.object({ id: Joi.string().uuid().required() });

const createEnquirySchema = Joi.object({
  name: Joi.string().trim().min(2).max(120).required(),
  phone: Joi.string().pattern(/^\d{10}$/).required(),
  society: Joi.string().trim().min(2).max(180).required(),
  city: Joi.string().trim().min(2).max(120).required(),
  reason: Joi.string().trim().min(1).max(100).required(),
  message: Joi.string().trim().min(5).max(5000).required(),
});

const updateEnquirySchema = Joi.object({
  status: Joi.string().valid('New', 'Contacted', 'Closed').required(),
  notes: Joi.string().allow('').max(5000).required(),
});

const enquiryIdSchema = Joi.object({ id: Joi.string().uuid().required() });

const createWebsiteResidentSchema = Joi.object({
  firstName: Joi.string().trim().min(1).max(100).required(),
  middleName: Joi.string().trim().max(100).allow('', null).default(''),
  lastName: Joi.string().trim().min(1).max(100).required(),
  dateOfBirth: Joi.date().iso().max('now').allow('', null).default(null),
  address: Joi.string().trim().max(500).allow('', null).default(''),
  email: Joi.string().trim().email({ tlds: { allow: false } }).max(255).required(),
  mobile: Joi.string().pattern(/^\d{10}$/).required().messages({ 'string.pattern.base': 'Mobile number must contain exactly 10 digits.' }),
  temporaryPassword: Joi.string().min(8).max(128)
    .pattern(/^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9\s])\S+$/)
    .required()
    .messages({ 'string.pattern.base': 'Password must include at least one letter, one number, and one special character, with no spaces.' }),
});

const websiteResidentIdSchema = Joi.object({ id: Joi.string().uuid().required() });
const updateWebsiteResidentSchema = createWebsiteResidentSchema.fork(
  ['temporaryPassword'],
  (schema) => schema.allow('', null).default('')
).append({ removeProfilePhoto: Joi.boolean().default(false) });

module.exports = {
  createBlogSchema,
  updateBlogSchema,
  blogIdSchema,
  createEnquirySchema,
  updateEnquirySchema,
  enquiryIdSchema,
  createWebsiteResidentSchema,
  websiteResidentIdSchema,
  updateWebsiteResidentSchema,
};
