const SESSION_KEY = 'shubhanivas-resident-session'
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '')

export function getResidentSession() {
  try {
    const session = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null')
    return session?.user?.roles?.includes('WEBSITE_RESIDENT') ? session : null
  } catch {
    return null
  }
}

export async function signInResident(email, password) {
  let response
  try {
    response = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), password, clientType: 'web' }),
    })
  } catch {
    throw new Error('Unable to reach the server. Check that the backend is running and try again.')
  }

  const result = await response.json().catch(() => ({}))
  const data = result.data
  if (!response.ok || !result.success || !data) {
    throw new Error(result.message || 'Unable to sign in. Check your credentials and try again.')
  }
  if (!data.user?.roles?.includes('WEBSITE_RESIDENT')) {
    throw new Error('This account does not have resident portal access.')
  }

  const session = { accessToken: data.accessToken, refreshToken: data.refreshToken, user: data.user }
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
  return session
}

export async function signOutResident() {
  const session = getResidentSession()
  if (session?.refreshToken) {
    try {
      await fetch(`${API_BASE_URL}/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: session.refreshToken }),
      })
    } catch {
      // Clear the local session even if the backend cannot be reached.
    }
  }
  sessionStorage.removeItem(SESSION_KEY)
}
