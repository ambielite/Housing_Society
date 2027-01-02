import { useDashboardFeedback } from '../../../lib/useDashboardFeedback.js';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { isValidEmail, passwordError } from '../../../utils/validators';
import TextField from '../../../components/ui/TextField';
import Alert from '../../../components/ui/Alert';
import { isValidPhone, phoneInputProps, sanitizePhone } from '../../../utils/phone';

const EMPTY = { firstName: '', lastName: '', email: '', phone: '', password: '', status: 'ACTIVE' };
const imageUrl = (value) => {
  if (!value) return '';
  if (/^https?:\/\//i.test(value)) return value;
  const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';
  return new URL(value, new URL(apiBase, window.location.origin)).toString();
};

/**
 * mode="create": all fields, sends the full payload.
 * mode="edit":   account contact details; sends only fields that changed.
 */
export default function UserForm({ mode, initialValues, societyId, allowUnassignedSociety = false, onSubmit, submitting, submitError, cancelTo, onCancel, readOnlyEmail = false }) {
  const isEdit = mode === 'edit';
  const [values, setValues] = useState({ ...EMPTY, ...initialValues });
  const [profilePicture, setProfilePicture] = useState(null);
  const [picturePreview, setPicturePreview] = useState(() => imageUrl(initialValues.profilePictureUrl));
  const [errors, setErrors] = useDashboardFeedback({}, 'error');
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [note, setNote] = useState('');
  const [leaveSocietyUnassigned, setLeaveSocietyUnassigned] = useState(false);

  useEffect(() => {
    if (!profilePicture) {
      setPicturePreview(imageUrl(initialValues.profilePictureUrl));
      return undefined;
    }
    const previewUrl = URL.createObjectURL(profilePicture);
    setPicturePreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [profilePicture]);

  const onChange = (event) => {
    setNote('');
    if (event.target.name === 'phone') setPhoneTouched(true);
    const value = event.target.name === 'phone' ? sanitizePhone(event.target.value) : event.target.value;
    setValues((v) => ({ ...v, [event.target.name]: value }));
  };

  const validate = () => {
    const next = {};
    if (!values.firstName.trim()) next.firstName = 'Enter a first name.';
    else if (values.firstName.trim().length > 100) next.firstName = 'Use 100 characters or fewer.';
    if (values.lastName.trim().length > 100) next.lastName = 'Use 100 characters or fewer.';
    if (!isValidPhone(values.phone)) next.phone = 'Enter exactly 10 digits.';
    if (!values.email.trim()) next.email = 'Enter an email address.';
    else if (!isValidEmail(values.email)) next.email = 'Enter a valid email address.';
    if (!isEdit) {
      const pwError = passwordError(values.password);
      if (pwError) next.password = pwError;
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!validate()) return;

    const trimmed = {
      firstName: values.firstName.trim(),
      lastName: values.lastName.trim(),
      phone: values.phone.trim(),
    };

    if (isEdit) {
      const changes = {};
      Object.keys(trimmed).forEach((key) => {
        if (trimmed[key] !== (initialValues[key] || '')) changes[key] = trimmed[key];
      });
      if (!readOnlyEmail) {
        const email = values.email.trim().toLowerCase();
        if (email !== (initialValues.email || '').trim().toLowerCase()) changes.email = email;
      }
      if (Object.keys(changes).length === 0 && !profilePicture) {
        setNote("You haven't changed anything yet.");
        return;
      }
      if (profilePicture) changes.profilePicture = profilePicture;
      onSubmit(changes);
      return;
    }

    const payload = {
      email: values.email.trim(),
      password: values.password,
      firstName: trimmed.firstName,
      status: values.status,
    };
    if (profilePicture) payload.profilePicture = profilePicture;
    if (trimmed.lastName) payload.lastName = trimmed.lastName;
    if (trimmed.phone) payload.phone = trimmed.phone;
    if (leaveSocietyUnassigned) payload.societyId = null;
    else if (societyId) payload.societyId = societyId;
    onSubmit(payload);
  };

  return (
    <form className="card form-wide" onSubmit={handleSubmit} noValidate>
      {onCancel && <p className="user-create-intro">Create an account for someone who needs to sign in.</p>}
      {submitError && <Alert>{submitError}</Alert>}
      {note && <Alert variant="success">{note}</Alert>}

      <div className="form-grid">
        <div className="field user-profile-picture-field">
          <label htmlFor="profilePicture">Profile picture</label>
          <div className="user-profile-picture-control">
            {picturePreview ? (
              <img className="user-profile-picture-preview" src={picturePreview} alt="Profile preview" />
            ) : (
              <span className="user-profile-picture-preview user-profile-picture-placeholder" aria-hidden="true">
                {values.firstName.trim().charAt(0).toUpperCase() || '?'}
              </span>
            )}
            <div>
              <input
                id="profilePicture"
                name="profilePicture"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => setProfilePicture(event.target.files?.[0] || null)}
              />
              <small className="field-hint">
                {isEdit ? 'Choose a new picture to replace the current one.' : 'PNG, JPG, or WEBP. Maximum size 5 MB.'}
              </small>
            </div>
          </div>
        </div>
        <TextField id="firstName" name="firstName" label="First name" value={values.firstName} onChange={onChange} error={errors.firstName} />
        <TextField id="lastName" name="lastName" label="Last name" value={values.lastName} onChange={onChange} error={errors.lastName} />
        <TextField
          id="email"
          name="email"
          type="email"
          label="Email"
          autoComplete="off"
          value={values.email}
          onChange={onChange}
          error={errors.email}
          readOnly={readOnlyEmail}
          hint={readOnlyEmail ? 'This email and password are shared for security sign-in. The employee code identifies each guard.' : isEdit ? 'Changing this email also changes the resident login email.' : undefined}
        />
        <div className="field"><TextField id="phone" name="phone" type="tel" label="Phone" value={values.phone} onChange={onChange} error={errors.phone} {...phoneInputProps} />{phoneTouched && values.phone.trim() && !isValidPhone(values.phone) && <small className="phone-guidance">Mobile number must be 10 digits.</small>}</div>
        {!isEdit && (
          <>
            <TextField
              id="password"
              name="password"
              type="password"
              label="Temporary password"
              autoComplete="new-password"
              hint="8 to 128 characters. Share it with the user securely."
              value={values.password}
              onChange={onChange}
              error={errors.password}
            />
            <div className="field">
              <label htmlFor="status">Starting status</label>
              <select id="status" name="status" className="input" value={values.status} onChange={onChange}>
                <option value="ACTIVE">Active - can sign in now</option>
                <option value="PENDING">Pending - cannot sign in yet</option>
                <option value="SUSPENDED">Suspended - blocked</option>
              </select>
            </div>
          </>
        )}
      </div>

      {!isEdit && allowUnassignedSociety && <label className="field-hint user-unassigned-society-option">
        <input
          type="checkbox"
          checked={leaveSocietyUnassigned}
          onChange={(event) => setLeaveSocietyUnassigned(event.target.checked)}
        />
        Leave society unassigned for now (for a new Society Admin)
      </label>}
      {!isEdit && societyId && !leaveSocietyUnassigned && <p className="field-hint">This user will be added to your society.</p>}
      {!isEdit && leaveSocietyUnassigned && <p className="field-hint">This account will have no society access until its Society Admin creates one.</p>}

      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Saving...' : isEdit ? 'Save changes' : 'Create user'}
        </button>
        {onCancel ? <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={submitting}>Cancel</button> : <Link to={cancelTo} className="btn btn-secondary">Cancel</Link>}
      </div>
    </form>
  );
}
