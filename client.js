import {settings} from './config.js'

export const provider = settings.provider === 'github' ? 'GitHub' : 'Google'
export let ready = /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(settings.url) &&
  /^sb_publishable_[a-zA-Z0-9_-]+$/.test(settings.key) &&
  ['google', 'github'].includes(settings.provider)

const home = new URL('./', location.href).href
const key = 'review-calibration-' + settings.url.split('.')[0].slice(8)
let client
let identity
export function start() {
  if (!ready || window.top !== window.self) throw Error('Unavailable')
  client = window.supabase.createClient(settings.url, settings.key, {
    auth: {flowType: 'pkce', storage: sessionStorage, storageKey: key,
      detectSessionInUrl: false, persistSession: true, autoRefreshToken: true}
  })
  client.auth.onAuthStateChange((event,session) => {
    if (identity && (!session || session.user.id !== identity)) {
      identity = null
      location.replace(home)
    }
  })
}

export async function currentUser() {
  const params = new URLSearchParams(location.search)
  if (location.search || location.hash) history.replaceState({}, '', home)
  if (params.has('error')) throw Error('Sign-in cancelled')
  if (params.get('code')) {
    const {error} = await client.auth.exchangeCodeForSession(params.get('code'))
    if (error) throw error
  }
  const {data, error} = await client.auth.getSession()
  if (error) throw error
  if (!data.session) {
    if (settings.checkProvider) {
      const res = await fetch(settings.url + '/auth/v1/settings', {
        headers: {apikey: settings.key}, cache:'no-store', signal:AbortSignal.timeout(8000)
      })
      if (!res.ok) throw Error('Sign-in temporarily unavailable.')
      const flags = await res.json()
      ready = flags.external?.[settings.provider] === true
    }
    return null
  }
  const verified = await client.auth.getUser()
  if (verified.error || !verified.data.user) throw Error('Could not confirm this session.')
  identity = verified.data.user.id
  return verified.data.user
}

export async function login() {
  const options = {redirectTo: home}
  if (settings.provider === 'google') options.queryParams = {prompt: 'select_account'}
  const {error} = await client.auth.signInWithOAuth({provider: settings.provider, options})
  if (error) throw error
}

export async function logout() {
  identity = null
  try {
    await Promise.race([client.auth.signOut({scope:'local'}),new Promise(r=>setTimeout(r,4000))])
  } finally {
    for (const k of Object.keys(sessionStorage)) {
      if (k === key || k.startsWith(key+'-')) sessionStorage.removeItem(k)
    }
    location.replace(home)
  }
}

export async function request(name, args = {}) {
  if (!identity) throw Error('No reviewer')
  const current = identity
  const {data, error} = await client.rpc(name, args).abortSignal(AbortSignal.timeout(16000))
  if (error) throw error
  if (identity !== current || !data) throw Error('Session changed')
  return data
}
