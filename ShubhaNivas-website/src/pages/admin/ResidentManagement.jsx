import { useEffect, useMemo, useState } from 'react'
import { Eye, EyeOff, ImagePlus, Pencil, Plus, Trash2, UserRound } from 'lucide-react'
import { formatAdminDate } from '../../lib/adminDashboardData.js'
import { getWebsiteResidentPhoto } from '../../lib/websiteContentApi.js'

const passwordRule = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9\s])\S{8,128}$/

function ResidentAvatar({ resident }) {
  const [photoUrl, setPhotoUrl] = useState('')
  useEffect(() => {
    let active = true
    let objectUrl = ''
    if (!resident.hasProfilePhoto) return undefined
    getWebsiteResidentPhoto(resident.id).then((blob) => {
      if (!active) return
      objectUrl = URL.createObjectURL(blob)
      setPhotoUrl(objectUrl)
    }).catch(() => {})
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [resident.id, resident.hasProfilePhoto])

  const initials = `${resident.firstName?.[0] || ''}${resident.lastName?.[0] || ''}`.toUpperCase()
  return <span className="admin-resident-avatar">{photoUrl ? <img src={photoUrl} alt={`${resident.firstName} ${resident.lastName}`} /> : resident.hasProfilePhoto ? <UserRound size={17} /> : initials || <UserRound size={17} />}</span>
}

function ResidentForm({ resident, onClose, onCreate, onSave, notify }) {
  const isEditing = Boolean(resident)
  const [values, setValues] = useState(() => ({ firstName: resident?.firstName || '', middleName: resident?.middleName || '', lastName: resident?.lastName || '', dateOfBirth: resident?.dateOfBirth ? String(resident.dateOfBirth).slice(0, 10) : '', address: resident?.address || '', email: resident?.email || '', mobile: resident?.mobile || '', temporaryPassword: '', confirmPassword: '', profilePhoto: null }))
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [photoPreview, setPhotoPreview] = useState('')
  const [storedPhotoUrl, setStoredPhotoUrl] = useState('')
  const [removeExistingPhoto, setRemoveExistingPhoto] = useState(false)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const today = new Date().toLocaleDateString('en-CA')

  useEffect(() => {
    if (!values.profilePhoto) {
      setPhotoPreview('')
      return undefined
    }
    const url = URL.createObjectURL(values.profilePhoto)
    setPhotoPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [values.profilePhoto])
  useEffect(() => {
    let active = true
    let objectUrl = ''
    if (!resident?.hasProfilePhoto) return undefined
    getWebsiteResidentPhoto(resident.id).then((blob) => {
      if (!active) return
      objectUrl = URL.createObjectURL(blob)
      setStoredPhotoUrl(objectUrl)
    }).catch(() => {})
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [resident?.id, resident?.hasProfilePhoto])

  const update = (event) => {
    const { name, value, files } = event.target
    if (name === 'mobile') {
      setValues((current) => ({ ...current, mobile: value.replace(/\D/g, '').slice(0, 10) }))
    } else if (name === 'profilePhoto') {
      const file = files?.[0]
      if (!file) return setValues((current) => ({ ...current, profilePhoto: null }))
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return setErrors((current) => ({ ...current, profilePhoto: 'Choose a JPG, PNG, or WEBP image.' }))
      if (file.size > 5 * 1024 * 1024) return setErrors((current) => ({ ...current, profilePhoto: 'Profile photo must be 5 MB or smaller.' }))
      setErrors((current) => ({ ...current, profilePhoto: '' }))
      setRemoveExistingPhoto(false)
      setValues((current) => ({ ...current, profilePhoto: file }))
    } else {
      setValues((current) => ({ ...current, [name]: value }))
    }
    setErrors((current) => ({ ...current, [name]: '' }))
  }

  const validate = () => {
    const next = {}
    if (!values.firstName.trim()) next.firstName = 'Enter the resident’s first name.'
    if (!values.lastName.trim()) next.lastName = 'Enter the resident’s last name.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) next.email = 'Enter a valid email address.'
    if (!/^\d{10}$/.test(values.mobile)) next.mobile = 'Enter exactly 10 digits.'
    if ((!isEditing || values.temporaryPassword) && !passwordRule.test(values.temporaryPassword)) next.temporaryPassword = 'Use at least 8 characters with a letter, a number, and a special character. Do not use spaces.'
    if ((!isEditing || values.temporaryPassword) && values.confirmPassword !== values.temporaryPassword) next.confirmPassword = 'Passwords do not match.'
    if (values.dateOfBirth && values.dateOfBirth > today) next.dateOfBirth = 'Date of birth cannot be in the future.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const submit = async (event) => {
    event.preventDefault()
    if (!validate()) return
    setSaving(true)
    try {
      const payload = { ...values, email: values.email.trim().toLowerCase(), firstName: values.firstName.trim(), middleName: values.middleName.trim(), lastName: values.lastName.trim(), address: values.address.trim(), removeProfilePhoto: removeExistingPhoto }
      if (isEditing) await onSave(resident.id, payload)
      else await onCreate(payload)
      notify(isEditing ? 'Resident details updated successfully.' : 'Resident account created successfully.')
      onClose()
    } catch (error) {
      if (/already exists/i.test(error.message)) setErrors((current) => ({ ...current, email: error.message }))
      else notify(error.message || 'Could not create resident account.')
    } finally {
      setSaving(false)
    }
  }

  const textField = (name, label, options = {}) => <label className={`admin-resident-field${options.wide ? ' is-wide' : ''}`} key={name}><span className="admin-resident-field-label">{label}{options.required && <span className="admin-required-mark"> *</span>}</span><input name={name} type={options.type || 'text'} value={values[name]} onChange={update} maxLength={options.maxLength} required={options.required} autoComplete={options.autoComplete} inputMode={options.inputMode} max={options.max} aria-invalid={Boolean(errors[name])} />{options.hint && <small>{options.hint}</small>}{errors[name] && <small className="admin-form-error">{errors[name]}</small>}</label>

  return <div className="admin-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}><section className="admin-modal admin-resident-modal" role="dialog" aria-modal="true" aria-labelledby="resident-form-title"><header><div><span className="feature-eyebrow">Resident management</span><h2 id="resident-form-title">{isEditing ? 'Edit resident' : 'Create resident account'}</h2><p>{isEditing ? 'Update this resident’s account and profile details.' : 'Resident is created without a society or unit assignment.'}</p></div><button className="admin-icon-button" type="button" aria-label="Close" onClick={onClose} disabled={saving}>×</button></header><form onSubmit={submit} noValidate>
    <div className="admin-resident-form-grid">
      <div className="admin-resident-photo-field is-wide"><span>Profile photo</span><label className="admin-resident-photo-control"><ImagePlus size={18} /><span>{values.profilePhoto?.name || 'Choose JPG, PNG, or WEBP'}</span><input name="profilePhoto" type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" onChange={update} /></label>{(photoPreview || (storedPhotoUrl && !removeExistingPhoto)) && <div className="admin-resident-photo-preview-row"><img className="admin-resident-photo-preview" src={photoPreview || storedPhotoUrl} alt="Resident profile preview" />{isEditing && resident.hasProfilePhoto && !values.profilePhoto && <button className="admin-resident-remove-photo" type="button" onClick={() => setRemoveExistingPhoto(true)}>Remove current photo</button>}</div>}{removeExistingPhoto && !values.profilePhoto && <button className="admin-resident-remove-photo" type="button" onClick={() => setRemoveExistingPhoto(false)}>Keep current photo</button>}{errors.profilePhoto && <small className="admin-form-error">{errors.profilePhoto}</small>}<small className="admin-field-hint">Maximum size 5 MB.</small></div>
      {textField('firstName', 'First name', { required: true, maxLength: 100, autoComplete: 'given-name' })}
      {textField('middleName', 'Middle name', { maxLength: 100 })}
      {textField('lastName', 'Last name', { required: true, maxLength: 100, autoComplete: 'family-name' })}
      {textField('dateOfBirth', 'Date of birth', { type: 'date', max: today })}
      {textField('email', 'Email address', { required: true, type: 'email', maxLength: 255, autoComplete: 'email' })}
      {textField('mobile', 'Mobile number', { required: true, maxLength: 10, inputMode: 'numeric', autoComplete: 'tel', hint: 'Exactly 10 digits (numbers only).' })}
      <label className="admin-resident-field is-wide">Address<textarea name="address" rows={3} maxLength={500} value={values.address} onChange={update} aria-invalid={Boolean(errors.address)} /><small>Up to 500 characters.</small>{errors.address && <small className="admin-form-error">{errors.address}</small>}</label>
      <label className="admin-resident-field"><span className="admin-resident-field-label">Temporary password{!isEditing && <span className="admin-required-mark"> *</span>}</span><span className="admin-resident-password"><input name="temporaryPassword" type={showPassword ? 'text' : 'password'} value={values.temporaryPassword} onChange={update} autoComplete="new-password" maxLength={128} aria-invalid={Boolean(errors.temporaryPassword)} /><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span><small>{isEditing ? 'Leave blank to keep the current password. ' : ''}At least 8 characters, including a letter, number, and special character.</small>{errors.temporaryPassword && <small className="admin-form-error">{errors.temporaryPassword}</small>}</label>
      <label className="admin-resident-field"><span className="admin-resident-field-label">Confirm password{!isEditing && <span className="admin-required-mark"> *</span>}</span><span className="admin-resident-password"><input name="confirmPassword" type={showConfirmPassword ? 'text' : 'password'} value={values.confirmPassword} onChange={update} autoComplete="new-password" maxLength={128} aria-invalid={Boolean(errors.confirmPassword)} /><button type="button" aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'} onClick={() => setShowConfirmPassword((visible) => !visible)}>{showConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span>{errors.confirmPassword && <small className="admin-form-error">{errors.confirmPassword}</small>}</label>
    </div>
    <footer><button className="admin-secondary-button" type="button" onClick={onClose} disabled={saving}>Cancel</button><button className="admin-primary-button" type="submit" disabled={saving}>{saving ? (isEditing ? 'Saving changes…' : 'Creating resident…') : (isEditing ? 'Save changes' : 'Create resident')}</button></footer>
  </form></section></div>
}

export default function ResidentManagement({ residents, loading, onCreateResident, onUpdateResident, onDeleteResident, query, notify }) {
  const [isCreating, setIsCreating] = useState(false)
  const [editingResident, setEditingResident] = useState(null)
  const [deletingId, setDeletingId] = useState('')
  const filtered = useMemo(() => residents.filter((resident) => `${resident.firstName} ${resident.middleName || ''} ${resident.lastName} ${resident.email} ${resident.mobile}`.toLowerCase().includes(query.trim().toLowerCase())), [residents, query])

  const deleteResident = async (resident) => {
    const fullName = [resident.firstName, resident.middleName, resident.lastName].filter(Boolean).join(' ')
    if (!window.confirm(`Delete ${fullName}’s resident account? The account will be deactivated and removed from this list.`)) return
    setDeletingId(resident.id)
    try {
      await onDeleteResident(resident.id)
      notify('Resident account deleted and deactivated.')
    } catch (error) {
      notify(error.message || 'Could not delete resident account.')
    } finally {
      setDeletingId('')
    }
  }

  return <>
    <div className="admin-list-toolbar"><span /><button className="admin-primary-button" type="button" onClick={() => setIsCreating(true)}><Plus size={16} />Add resident</button></div>
    <section className="admin-panel admin-table-panel"><div className="admin-table-scroll"><table className="admin-table admin-resident-table"><thead><tr><th>Resident</th><th>Email</th><th>Mobile</th><th>Date of birth</th><th>Account</th><th>Created</th><th>Actions</th></tr></thead><tbody>{loading ? <tr><td colSpan="7" className="admin-table-empty">Loading resident records…</td></tr> : filtered.map((resident) => <tr key={resident.id}><td><div className="admin-resident-record"><ResidentAvatar resident={resident} /><span><b>{[resident.firstName, resident.middleName, resident.lastName].filter(Boolean).join(' ')}</b><small>{resident.address || 'No address provided'}</small></span></div></td><td>{resident.email}</td><td>{resident.mobile}</td><td>{resident.dateOfBirth ? formatAdminDate(resident.dateOfBirth, { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</td><td><span className={`admin-status-badge status-${resident.status.toLowerCase()}`}>{resident.status}</span></td><td>{formatAdminDate(resident.createdAt)}</td><td><div className="admin-resident-actions"><button className="admin-resident-action-edit" type="button" title={`Edit ${resident.firstName}`} aria-label={`Edit ${resident.firstName} ${resident.lastName}`} onClick={() => setEditingResident(resident)}><Pencil size={15} /></button><button className="admin-resident-action-delete" type="button" title={`Delete ${resident.firstName}`} aria-label={`Delete ${resident.firstName} ${resident.lastName}`} disabled={deletingId === resident.id} onClick={() => deleteResident(resident)}>{deletingId === resident.id ? <span className="admin-resident-action-spinner" /> : <Trash2 size={15} />}</button></div></td></tr>)}{!loading && !filtered.length && <tr><td colSpan="7" className="admin-table-empty">{residents.length ? 'No residents match your search.' : 'No resident accounts yet. Create the first one to get started.'}</td></tr>}</tbody></table></div></section>
    {isCreating && <ResidentForm onClose={() => setIsCreating(false)} onCreate={onCreateResident} notify={notify} />}
    {editingResident && <ResidentForm resident={editingResident} onClose={() => setEditingResident(null)} onSave={onUpdateResident} notify={notify} />}
  </>
}
