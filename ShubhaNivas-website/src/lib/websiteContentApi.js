import { getAdminSession } from './adminAuth.js'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '')

async function request(path, { admin = false, method = 'GET', body } = {}) {
  const headers = {}
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData
  if (body !== undefined && !isFormData) headers['Content-Type'] = 'application/json'
  if (admin) {
    const session = getAdminSession()
    if (!session?.accessToken) throw new Error('Please sign in to the admin dashboard again.')
    headers.Authorization = `Bearer ${session.accessToken}`
  }

  let response
  try {
    response = await fetch(`${API_BASE_URL}/website-content${path}`, {
      method,
      headers,
      ...(body === undefined ? {} : { body: isFormData ? body : JSON.stringify(body) }),
    })
  } catch {
    throw new Error('Unable to reach the server. Check that the backend is running and try again.')
  }

  const result = await response.json().catch(() => ({}))
  if (!response.ok || !result.success) {
    throw new Error(result.message || 'The request could not be completed.')
  }
  return result.data
}

export const getPublishedBlogs = () => request('/blogs')
export const getAdminBlogs = () => request('/admin/blogs', { admin: true })
export const uploadWebsiteBlogAsset = (file) => {
  const body = new FormData()
  body.append('file', file)
  return request('/admin/assets', { admin: true, method: 'POST', body })
}
export const getWebsiteAssetUrl = (value) => {
  if (!value) return ''
  if (/^https?:\/\//i.test(value)) return value
  return new URL(value, new URL(API_BASE_URL, window.location.origin).origin).href
}
export const createBlog = (blog) => request('/admin/blogs', { admin: true, method: 'POST', body: blog })
export const updateBlog = (id, blog) => request(`/admin/blogs/${encodeURIComponent(id)}`, { admin: true, method: 'PUT', body: blog })
export const deleteBlog = (id) => request(`/admin/blogs/${encodeURIComponent(id)}`, { admin: true, method: 'DELETE' })
export const getAdminEnquiries = () => request('/admin/enquiries', { admin: true })
export const createWebsiteEnquiry = (enquiry) => request('/enquiries', { method: 'POST', body: enquiry })
export const updateWebsiteEnquiry = (id, values) => request(`/admin/enquiries/${encodeURIComponent(id)}`, { admin: true, method: 'PATCH', body: values })
export const deleteWebsiteEnquiry = (id) => request(`/admin/enquiries/${encodeURIComponent(id)}`, { admin: true, method: 'DELETE' })
export const getAdminWebsiteResidents = () => request('/admin/residents', { admin: true })
export const createWebsiteResident = (resident) => {
  const body = new FormData()
  Object.entries(resident).forEach(([key, value]) => {
    if (value !== undefined && value !== null && key !== 'confirmPassword') body.append(key, value)
  })
  return request('/admin/residents', { admin: true, method: 'POST', body })
}
export const updateWebsiteResident = (id, resident) => {
  const body = new FormData()
  Object.entries(resident).forEach(([key, value]) => {
    if (value !== undefined && value !== null && key !== 'confirmPassword') body.append(key, value)
  })
  return request(`/admin/residents/${encodeURIComponent(id)}`, { admin: true, method: 'PATCH', body })
}
export const deleteWebsiteResident = (id) => request(`/admin/residents/${encodeURIComponent(id)}`, { admin: true, method: 'DELETE' })
export const getWebsiteResidentPhoto = async (id) => {
  const session = getAdminSession()
  if (!session?.accessToken) throw new Error('Please sign in to the admin dashboard again.')
  const response = await fetch(`${API_BASE_URL}/website-content/admin/residents/${encodeURIComponent(id)}/photo`, {
    headers: { Authorization: `Bearer ${session.accessToken}` },
  })
  if (!response.ok) throw new Error('Could not load resident profile photo.')
  return response.blob()
}
