<template>
  <div class="screen active">
    <div class="auth-wrap" style="justify-content:flex-start;padding-top:calc(24px + var(--safe-t))">
      <NuxtLink to="/auth/login" class="back-btn">
        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7"/></svg>
        Back
      </NuxtLink>
      <h2 class="title">Create account</h2>
      <p class="subtitle" style="margin-bottom:28px">Start tracking your gains today</p>

      <form class="form-stack" novalidate @submit.prevent="onRegister">
        <div>
          <label class="label">Email</label>
          <input v-model="email" type="email" class="field" autocomplete="email" placeholder="you@email.com">
        </div>
        <div class="field-wrap">
          <label class="label">Password</label>
          <input
            :type="show1 ? 'text' : 'password'"
            v-model="password"
            class="field"
            autocomplete="new-password"
            placeholder="Min. 8 characters"
          >
          <button type="button" class="eye-btn" @click="show1 = !show1">
            <svg v-if="!show1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
            <svg v-else fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"/></svg>
          </button>
        </div>
        <div class="field-wrap">
          <label class="label">Confirm Password</label>
          <input
            :type="show2 ? 'text' : 'password'"
            v-model="password2"
            class="field"
            autocomplete="new-password"
            placeholder="Repeat password"
          >
          <button type="button" class="eye-btn" @click="show2 = !show2">
            <svg v-if="!show2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
            <svg v-else fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"/></svg>
          </button>
        </div>
        <p v-if="error" class="err">{{ error }}</p>
        <button type="submit" class="btn btn-brand" :disabled="loading">{{ loading ? 'Creating…' : 'Create Account' }}</button>
      </form>

      <div class="divider">or</div>

      <button class="btn btn-google" :disabled="loading" @click="onGoogle">
        <svg viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
        Sign up with Google
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
definePageMeta({ layout: false })

const auth = useAuthClient()
const { refresh } = useAppUser()
const { toast } = useToast()

const email = ref('')
const password = ref('')
const password2 = ref('')
const show1 = ref(false)
const show2 = ref(false)
const loading = ref(false)
const error = ref('')

function validate(): boolean {
  const trimmed = email.value.trim()
  if (!trimmed) {
    error.value = 'Enter your email'
    return false
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    error.value = 'Enter a valid email'
    return false
  }
  if (!password.value) {
    error.value = 'Enter a password'
    return false
  }
  if (password.value.length < 8) {
    error.value = 'Password must be at least 8 characters'
    return false
  }
  if (password.value !== password2.value) {
    error.value = 'Passwords do not match'
    return false
  }
  return true
}

async function onRegister() {
  error.value = ''
  if (!validate()) return
  loading.value = true
  try {
    const name = email.value.trim().split('@')[0] || 'Athlete'
    const { error: err } = await auth.signUp.email({
      email: email.value.trim(),
      password: password.value,
      name
    })
    if (err) {
      error.value = err.message || 'Could not create account'
      return
    }
    await refresh()
    toast('Account created!')
    await navigateTo('/')
  } catch (e: unknown) {
    error.value = e instanceof Error ? e.message : 'Registration failed'
  } finally {
    loading.value = false
  }
}

async function onGoogle() {
  loading.value = true
  try {
    await auth.signIn.social({
      provider: 'google',
      callbackURL: '/',
      errorCallbackURL: '/auth/register'
    })
  } catch (e: unknown) {
    toast(e instanceof Error ? e.message : 'Google sign-up failed')
    loading.value = false
  }
}
</script>
